import { Module } from '@nestjs/common';
import { MessageBrokerModule } from '../message-broker/message-broker.module';
import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from '../mongo/mongo.module';
import { SchedulerService } from './services/scheduler/scheduler.service';
import { LiveStreamService } from './services/live-stream/live-stream.service';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { ScheduleModule } from '@nestjs/schedule';
import { InternetTestService } from './services/internet-test/internet-test.service';

@Module({
  imports: [
    MongoModule,
    DisqusFetcherModule,
    MessageBrokerModule,
    RedisCacheModule,
    ScheduleModule.forRoot(),
  ],
  providers: [SchedulerService, LiveStreamService, InternetTestService],
  exports: [LiveStreamService],
})
export class SchedulerModule {}
