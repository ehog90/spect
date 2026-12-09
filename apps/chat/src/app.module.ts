import {
  ChatConversation,
  ChatConversationSchema,
  ChatConversationTurn,
  ChatConversationTurnSchema,
} from '@ehog90/spect-entities';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';

import { anthropicProvider } from './anthropic.provider';
import { ChatController } from './chat.controller';
import { ChatOptions } from './chat-options';
import { ChatService } from './chat/chat.service';
import { ConversationRepository } from './conversations/conversation-repository';
import { ConversationStore } from './conversations/conversation-store';
import { ConversationSummarizer } from './conversations/conversation-summarizer';
import { EmptyErrorsFilter } from './empty-errors.filter';
import { SpectMcpTools } from './mcp/spect-mcp-tools';
import { EntityResolver } from './responses/entity-resolver';
import { PlaceLocator } from './responses/place-locator';

const mongoHost = process.env.MONGO_HOST || 'localhost';
const mongoPort = (() => {
  const port = Number.parseInt(process.env.MONGO_PORT ?? '', 10);
  return /^\s*\d+\s*$/.test(process.env.MONGO_PORT ?? '') &&
    port > 0 &&
    port <= 65535
    ? port
    : 27017;
})();

@Module({
  imports: [
    // Conversations are stored in the same MongoDB as the other services (MONGO_HOST / MONGO_PORT).
    MongooseModule.forRoot(
      `mongodb://${mongoHost}:${mongoPort}/disqus-finder-dotnet`,
      {
        // The app starts without MongoDB; the conversation store reports it when it is used.
        lazyConnection: true,
        // The indexes are created by the repository on first use (and again after a failure).
        autoIndex: false,
        autoCreate: false,
        appName: 'spect-chat',
        connectTimeoutMS: 15_000,
        waitQueueTimeoutMS: 10_000,
        // Chat traffic is light; keep the pool small (each connection costs mongod ~1 MB).
        maxPoolSize: 5,
        maxIdleTimeMS: 60_000,
      },
    ),
    MongooseModule.forFeature([
      { name: ChatConversation.name, schema: ChatConversationSchema },
      { name: ChatConversationTurn.name, schema: ChatConversationTurnSchema },
    ]),
  ],
  controllers: [ChatController],
  providers: [
    anthropicProvider,
    ChatOptions,
    SpectMcpTools,
    ConversationRepository,
    ConversationStore,
    ConversationSummarizer,
    EntityResolver,
    PlaceLocator,
    ChatService,
    { provide: APP_FILTER, useClass: EmptyErrorsFilter },
  ],
})
export class AppModule {}
