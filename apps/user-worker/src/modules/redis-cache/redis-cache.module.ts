import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ScheduleModule } from '@nestjs/schedule';

import { MongoModule } from '../mongo/mongo.module';
import { CommentSubscriberService } from './services/comment-subscriber/comment-subscriber.service';
import { DisqusBlockExpiryStoreService } from './services/disqus-block-expiry-store/disqus-block-expiry-store.service';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';

@Module({
  imports: [CqrsModule, ScheduleModule.forRoot(), MongoModule],
  providers: [
    RedisCacheService,
    CommentSubscriberService,
    DisqusBlockExpiryStoreService,
  ],
  exports: [
    RedisCacheService,
    CommentSubscriberService,
    DisqusBlockExpiryStoreService,
  ],
})
export class RedisCacheModule {}
