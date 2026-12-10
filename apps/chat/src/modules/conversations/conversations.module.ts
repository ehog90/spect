import {
  ChatConversation,
  ChatConversationSchema,
  ChatConversationTurn,
  ChatConversationTurnSchema,
} from '@ehog90/spect-entities';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ClaudeModule } from '../claude/claude.module';
import { ConversationRepositoryService } from './services/conversation-repository.service';
import { ConversationStore } from './services/conversation-store.service';
import { ConversationSummarizer } from './services/conversation-summarizer.service';

/** Stored conversations (chat-conversations, chat-conversation-turns), the in-memory store and the summaries. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ChatConversation.name, schema: ChatConversationSchema },
      { name: ChatConversationTurn.name, schema: ChatConversationTurnSchema },
    ]),
    ClaudeModule,
  ],
  providers: [
    ConversationRepositoryService,
    ConversationStore,
    ConversationSummarizer,
  ],
  exports: [
    ConversationRepositoryService,
    ConversationStore,
    ConversationSummarizer,
  ],
})
export class ConversationsModule {}
