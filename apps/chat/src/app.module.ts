import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';

import { ChatModule } from './modules/chat/chat.module';
import { EmptyErrorsFilter } from './common/filters/empty-errors.filter';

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
    ChatModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: EmptyErrorsFilter }],
})
export class AppModule {}
