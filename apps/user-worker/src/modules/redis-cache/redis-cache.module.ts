import { ScheduleModule } from '@nestjs/schedule';
import { MongoModule } from '../mongo/mongo.module';
import { Module } from '@nestjs/common';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';
import { CommentSubscriberService } from './services/comment-subscriber/comment-subscriber.service';

@Module({
  imports: [ScheduleModule.forRoot(), MongoModule],
  providers: [RedisCacheService, CommentSubscriberService],
  exports: [RedisCacheService, CommentSubscriberService],
})
export class RedisCacheModule {}
