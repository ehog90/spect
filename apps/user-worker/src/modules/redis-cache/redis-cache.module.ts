import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ScheduleModule } from '@nestjs/schedule';

import { MongoModule } from '../mongo/mongo.module';
import { CommentEventHandler } from './handlers/comment.handler';
import { CommentSubscriberService } from './services/comment-subscriber/comment-subscriber.service';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';

@Module({
  imports: [CqrsModule, ScheduleModule.forRoot(), MongoModule],
  providers: [RedisCacheService, CommentSubscriberService, CommentEventHandler],
  exports: [RedisCacheService, CommentSubscriberService],
})
export class RedisCacheModule {}
