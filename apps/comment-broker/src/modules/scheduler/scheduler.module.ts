import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ScheduleModule } from '@nestjs/schedule';

import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { KafkaModule } from '../kafka/kafka.module';
import { MessageBrokerModule } from '../message-broker/message-broker.module';
import { MongoModule } from '../mongo/mongo.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { BackfillController } from './controllers/backfill/backfill.controller';
import { CommentController } from './controllers/comment/comment.controller';
import { NewThreadEventHandler } from './handlers/new.thread.handler';
import { BackfillService } from './services/backfill/backfill.service';
import { InternetTestService } from './services/internet-test/internet-test.service';
import { LiveStreamService } from './services/live-stream/live-stream.service';
import { LiveThreadsDistributorService } from './services/live-threads/live-threads-distributor.service';
import { SchedulerService } from './services/scheduler/scheduler.service';

@Module({
  imports: [
    MongoModule,
    DisqusFetcherModule,
    MessageBrokerModule,
    RedisCacheModule,
    KafkaModule,
    ScheduleModule.forRoot(),
    CqrsModule,
  ],
  providers: [
    SchedulerService,
    BackfillService,
    LiveStreamService,
    LiveThreadsDistributorService,
    InternetTestService,
    NewThreadEventHandler,
  ],
  exports: [LiveStreamService],
  controllers: [CommentController, BackfillController],
})
export class SchedulerModule {}
