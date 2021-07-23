import { ScheduleModule } from '@nestjs/schedule';
import { MongoModule } from '../mongo/mongo.module';
import { Module } from '@nestjs/common';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';
import { CommentSubscriberService } from './services/comment-subscriber/comment-subscriber.service';
import { RedisModule } from 'nestjs-redis';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    MongoModule,
    RedisModule.register({
      url: process.env.REDIS_HOST ?? 'localhost',
    }),
  ],
  providers: [RedisCacheService, CommentSubscriberService],
  exports: [RedisCacheService, CommentSubscriberService],
})
export class RedisCacheModule {}
