import { ScheduleModule } from '@nestjs/schedule';
import { MongoModule } from '../mongo/mongo.module';
import { Module } from '@nestjs/common';
import { CommentSubscriberService } from './services/comment-subscriber/comment-subscriber.service';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';
import { CqrsModule } from '@nestjs/cqrs';
import { CommentEventHandler } from './handlers/comment.handler';

@Module({
  imports: [CqrsModule, ScheduleModule.forRoot(), MongoModule],
  providers: [RedisCacheService, CommentSubscriberService, CommentEventHandler],
  exports: [RedisCacheService, CommentSubscriberService],
})
export class RedisCacheModule {}
