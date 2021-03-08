import { Module } from '@nestjs/common';
import { CommentBrokerModule } from '../comment-broker/comment-broker.module';
import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from '../mongo/mongo.module';
import { SchedulerService } from './services/scheduler/scheduler.service';
import { LiveStreamService } from './services/live-stream/live-stream.service';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';

@Module({
  imports: [
    MongoModule,
    DisqusFetcherModule,
    CommentBrokerModule,
    RedisCacheModule,
  ],
  providers: [SchedulerService, LiveStreamService],
  exports: [LiveStreamService],
})
export class SchedulerModule {}
