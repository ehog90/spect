import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';

import { Conversation } from '../models/conversation';
import {
  ConversationRepositoryService,
  deserializeMessages,
  type TurnRecord,
} from './conversation-repository.service';

const IDLE_TIMEOUT_MS = 60 * 60 * 1000;

/**
 * Conversations: stored in MongoDB through {@link ConversationRepositoryService}, with the ones in use cached in memory.
 * Conversations idle for longer than an hour leave the cache and are loaded again when used.
 */
@Injectable()
export class ConversationStore {
  private readonly logger = new Logger(ConversationStore.name);
  private readonly conversations = new Map<string, Conversation>();

  constructor(private readonly repository: ConversationRepositoryService) {}

  /** The conversation with `id` from the cache or the database, or a new one when it is null or unknown. */
  async getOrCreate(id: string | null | undefined): Promise<Conversation> {
    this.removeIdle();
    if (id && id.trim().length > 0) {
      const cached = this.conversations.get(id);
      if (cached) {
        cached.lastUsed = new Date();
        return cached;
      }
      const loaded = await this.load(id);
      if (loaded) {
        // Two requests may load the same conversation at once; both must use the same instance (and lock).
        const existing = this.conversations.get(id);
        if (existing) {
          return existing;
        }
        this.conversations.set(id, loaded);
        return loaded;
      }
    }
    const conversation = new Conversation(
      randomUUID().replaceAll('-', ''),
      new Date(),
    );
    this.conversations.set(conversation.id, conversation);
    return conversation;
  }

  /**
   * Stores a finished turn. A failed save is logged, not thrown: the user already has the answer, and the
   * conversation goes on from memory.
   */
  async saveTurn(
    conversation: Conversation,
    turn: TurnRecord,
    model: string,
  ): Promise<void> {
    if (conversation.deleted) {
      return;
    }
    const knownThreads = [...conversation.known.threads.values()];
    try {
      await this.repository.saveTurn(conversation, turn, knownThreads, model);
    } catch (error) {
      this.logger.error(
        `Could not store turn ${turn.index} of conversation ${conversation.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Deletes the conversation from the cache and the database. False when it did not exist. */
  async remove(id: string): Promise<boolean> {
    const conversation = this.conversations.get(id);
    const cached = this.conversations.delete(id);
    if (conversation) {
      conversation.deleted = true;
    }
    const stored = await this.repository.delete(id);
    return cached || stored;
  }

  private async load(id: string): Promise<Conversation | null> {
    const document = await this.repository.get(id);
    if (!document) {
      return null;
    }
    const turns = await this.repository.getTurns(id);
    const conversation = new Conversation(document.id, document.createdAt);
    conversation.summary = document.summary;
    conversation.summaryFromCommand = document.summaryFromCommand;
    conversation.turnCount =
      turns.length === 0 ? 0 : turns[turns.length - 1].index + 1;
    conversation.lastUsed = new Date();
    for (const turn of turns) {
      const messages = deserializeMessages(turn.messages);
      conversation.messages.push(...messages);
      conversation.turnMessageCounts.push(messages.length);
    }
    for (const thread of document.knownThreads) {
      conversation.known.threads.set(thread.threadId, thread);
    }
    return conversation;
  }

  private removeIdle(): void {
    const cutoff = Date.now() - IDLE_TIMEOUT_MS;
    for (const [id, conversation] of this.conversations) {
      // A conversation whose turn is running is in use, however long ago it started.
      if (conversation.lastUsed.getTime() < cutoff && conversation.lock.free) {
        this.conversations.delete(id);
      }
    }
  }
}
