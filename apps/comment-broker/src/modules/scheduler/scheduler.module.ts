import { Module } from '@nestjs/common';
import { MessageBrokerModule } from '../message-broker/message-broker.module';
import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from '../mongo/mongo.module';
import { SchedulerService } from './services/scheduler/scheduler.service';
import { LiveStreamService } from './services/live-stream/live-stream.service';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';

@Module({
  imports: [
    MongoModule,
    DisqusFetcherModule,
    MessageBrokerModule,
    RedisCacheModule,
  ],
  providers: [SchedulerService, LiveStreamService],
  exports: [LiveStreamService],
})
export class SchedulerModule {}
