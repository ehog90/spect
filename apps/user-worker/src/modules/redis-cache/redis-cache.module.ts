import { ScheduleModule } from '@nestjs/schedule';
import { MongoModule } from '../mongo/mongo.module';
import { Module } from '@nestjs/common';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';

@Module({
  imports: [ScheduleModule.forRoot(), MongoModule],
  providers: [RedisCacheService],
  exports: [RedisCacheService],
})
export class RedisCacheModule {}
