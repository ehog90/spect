import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  ChatConversation,
  ChatConversationTurn,
  type Thread,
} from '@ehog90/spect-entities';
import type { Model } from 'mongoose';

import {
  dateTimeOffsetValue,
  dotnetJson,
  MIN_DATE,
  RawJson,
} from '../../../common/utils/dotnet-json';
import { SavedThread } from '../../responses/types/saved-thread';
import type { Conversation, StoredMessage } from '../models/conversation';

/** A stored conversation without its turns, as read back. */
export type ConversationRecord = {
  id: string;
  summary: string | null;
  summaryFromCommand: boolean;
  createdAt: Date;
  lastUsedAt: Date;
  turnCount: number;
  model: string | null;
  knownThreads: SavedThread[];
};

/** One question and its answer, with the messages it added to the Claude history. */
export type TurnRecord = {
  id: string;
  conversationId: string;
  index: number;
  createdAt: Date;
  message: string;
  /** The chat response as the client got it (JSON). */
  response: string;
  /** The Claude messages of this turn as JSON, kept as a string so they come back byte-identical. */
  messages: string;
};

const asDate = (value: unknown): Date =>
  value instanceof Date ? value : MIN_DATE;

const toRecord = (document: Record<string, unknown>): ConversationRecord => ({
  id: String(document._id),
  summary: typeof document.summary === 'string' ? document.summary : null,
  summaryFromCommand: document.summaryFromCommand === true,
  createdAt: asDate(document.createdAt),
  lastUsedAt: asDate(document.lastUsedAt),
  turnCount: typeof document.turnCount === 'number' ? document.turnCount : 0,
  model: typeof document.model === 'string' ? document.model : null,
  knownThreads: Array.isArray(document.knownThreads)
    ? document.knownThreads.map((thread) =>
        SavedThread.fromDocument(thread as Partial<Thread>),
      )
    : [],
});

const toTurn = (document: Record<string, unknown>): TurnRecord => ({
  id: String(document._id),
  conversationId: String(document.conversationId ?? ''),
  index: typeof document.index === 'number' ? document.index : 0,
  createdAt: asDate(document.createdAt),
  message: typeof document.message === 'string' ? document.message : '',
  response: typeof document.response === 'string' ? document.response : '',
  messages: typeof document.messages === 'string' ? document.messages : '[]',
});

/** The JSON of the Claude messages of a turn, as the .NET SDK wrote it. */
export const serializeMessages = (messages: StoredMessage[]): string =>
  dotnetJson(messages);

export const deserializeMessages = (json: string): StoredMessage[] =>
  (JSON.parse(json) as StoredMessage[] | null) ?? [];

/**
 * Stores conversations in MongoDB (same `MONGO_HOST` / `MONGO_PORT` as the other services), in the
 * `chat-conversations` and `chat-conversation-turns` collections. Turns are stored one document each, so saving a turn
 * is an insert and no document grows with the conversation.
 */
@Injectable()
export class ConversationRepositoryService {
  private indexes: Promise<void> | null = null;

  constructor(
    @InjectModel(ChatConversation.name)
    private readonly conversations: Model<ChatConversation>,
    @InjectModel(ChatConversationTurn.name)
    private readonly turns: Model<ChatConversationTurn>,
  ) {}

  /** Conversations used most recently first. `before` pages by last use. */
  async list(
    limit: number,
    before: Date | null,
  ): Promise<ConversationRecord[]> {
    await this.ensureIndexes();
    const documents = await this.conversations
      .find(before ? { lastUsedAt: { $lt: before } } : {}, { knownThreads: 0 })
      .sort({ lastUsedAt: -1 })
      .limit(limit)
      .lean()
      .exec();
    return documents.map((document) =>
      toRecord(document as unknown as Record<string, unknown>),
    );
  }

  async get(id: string): Promise<ConversationRecord | null> {
    await this.ensureIndexes();
    const document = await this.conversations
      .findOne({ _id: id })
      .lean()
      .exec();
    return document
      ? toRecord(document as unknown as Record<string, unknown>)
      : null;
  }

  /** The turns of a conversation in order. */
  async getTurns(conversationId: string): Promise<TurnRecord[]> {
    await this.ensureIndexes();
    const documents = await this.turns
      .find({ conversationId })
      .sort({ index: 1 })
      .lean()
      .exec();
    return documents.map((document) =>
      toTurn(document as unknown as Record<string, unknown>),
    );
  }

  /** Adds a turn and updates the conversation (created on its first turn). */
  async saveTurn(
    conversation: Conversation,
    turn: TurnRecord,
    knownThreads: SavedThread[],
    model: string,
  ) {
    await this.ensureIndexes();
    // Replace, not insert: a retried save of the same turn must not fail on the unique index.
    await this.turns
      .replaceOne(
        { _id: turn.id },
        {
          _id: turn.id,
          conversationId: turn.conversationId,
          index: turn.index,
          createdAt: turn.createdAt,
          message: turn.message,
          response: turn.response,
          messages: turn.messages,
        },
        { upsert: true },
      )
      .exec();
    // An edited turn replaces the one at its index: the turns after it belong to the old history.
    await this.turns
      .deleteMany({
        conversationId: conversation.id,
        index: { $gt: turn.index },
      })
      .exec();
    await this.conversations
      .updateOne(
        { _id: conversation.id },
        {
          $setOnInsert: { createdAt: conversation.createdAt },
          $set: {
            lastUsedAt: turn.createdAt,
            turnCount: turn.index + 1,
            summary: conversation.summary,
            summaryFromCommand: conversation.summaryFromCommand,
            model,
            knownThreads: knownThreads.map((thread) => thread.toDocument()),
          },
        },
        { upsert: true, setDefaultsOnInsert: false },
      )
      .exec();
  }

  /** Deletes the conversation and its turns. False when there was no such conversation. */
  async delete(id: string): Promise<boolean> {
    await this.ensureIndexes();
    const turns = await this.turns.deleteMany({ conversationId: id }).exec();
    const conversation = await this.conversations.deleteOne({ _id: id }).exec();
    return conversation.deletedCount > 0 || turns.deletedCount > 0;
  }

  /** Creates the indexes once; tried again on the next call when it failed (for example Mongo was down). */
  private ensureIndexes(): Promise<void> {
    // Creating an existing index is a no-op, so a race that runs this twice is harmless.
    this.indexes ??= (async () => {
      await this.turns.createIndexes();
      await this.conversations.createIndexes();
    })().catch((error: unknown) => {
      this.indexes = null;
      throw error;
    });
    return this.indexes;
  }
}

/** A conversation in the list of `GET /api/chat/conversations`. */
export const conversationSummaryDto = (record: ConversationRecord) => ({
  id: record.id,
  summary: record.summary,
  createdAt: dateTimeOffsetValue(record.createdAt),
  lastUsedAt: dateTimeOffsetValue(record.lastUsedAt),
  turnCount: record.turnCount,
  model: record.model,
});

/** One question and the chat response it got, as the client received it then. */
export const conversationTurnDto = (turn: TurnRecord) => ({
  index: turn.index,
  createdAt: dateTimeOffsetValue(turn.createdAt),
  message: turn.message,
  response: new RawJson(turn.response),
});
