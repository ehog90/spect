import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { Thread } from './thread.schema.js';

/** A stored chat conversation without its turns: what the conversation list shows. */
@Schema({ collection: 'chat-conversations', versionKey: false })
export class ChatConversation {
  @Prop({ type: String })
  _id: string;

  /** Short summary of the first prompt. */
  @Prop({ type: String, default: null })
  summary: string | null;

  /** The summary comes from a slash command's turn; the next ordinary turn writes it again. */
  @Prop({ default: false })
  summaryFromCommand: boolean;

  @Prop()
  createdAt: Date;

  @Prop()
  lastUsedAt: Date;

  @Prop({ default: 0 })
  turnCount: number;

  @Prop({ type: String, default: null })
  model: string | null;

  /** Threads seen in tool results, so a reloaded conversation can still show them. */
  @Prop({ type: [Object], default: [] })
  knownThreads: Thread[];
}

export type ChatConversationDocument = ChatConversation & Document<string>;

export const ChatConversationSchema = SchemaFactory.createForClass(ChatConversation);

ChatConversationSchema.index({ lastUsedAt: -1 });

/** One question and its answer, with the messages it added to the Claude history. */
@Schema({ collection: 'chat-conversation-turns', versionKey: false })
export class ChatConversationTurn {
  @Prop({ type: String })
  _id: string;

  @Prop()
  conversationId: string;

  /** 0 for the first turn. */
  @Prop()
  index: number;

  @Prop()
  createdAt: Date;

  @Prop()
  message: string;

  /** The chat response as the client got it (JSON). */
  @Prop()
  response: string;

  /**
   * The Claude messages of this turn as a JSON string rather than BSON, so they come back byte-identical: thinking
   * signatures and the prompt cache depend on it.
   */
  @Prop({ default: '[]' })
  messages: string;
}

export type ChatConversationTurnDocument = ChatConversationTurn & Document<string>;

export const ChatConversationTurnSchema = SchemaFactory.createForClass(ChatConversationTurn);

ChatConversationTurnSchema.index({ conversationId: 1, index: 1 }, { unique: true });
