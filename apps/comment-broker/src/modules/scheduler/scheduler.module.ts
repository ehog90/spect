import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ScheduleModule } from '@nestjs/schedule';

import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MessageBrokerModule } from '../message-broker/message-broker.module';
import { MongoModule } from '../mongo/mongo.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { BackfillController } from './controllers/backfill/backfill.controller';
import { CommentController } from './controllers/comment/comment.controller';
import { NewThreadEventHandler } from './handlers/new.thread.handler';
import { InternetTestService } from './services/internet-test/internet-test.service';
import { LiveStreamService } from './services/live-stream/live-stream.service';
import { SchedulerService } from './services/scheduler/scheduler.service';

@Module({
  imports: [
    MongoModule,
    DisqusFetcherModule,
    MessageBrokerModule,
    RedisCacheModule,
    ScheduleModule.forRoot(),
    CqrsModule,
  ],
  providers: [
    SchedulerService,
    LiveStreamService,
    InternetTestService,
    NewThreadEventHandler,
  ],
  exports: [LiveStreamService],
  controllers: [CommentController, BackfillController],
})
export class SchedulerModule {}
