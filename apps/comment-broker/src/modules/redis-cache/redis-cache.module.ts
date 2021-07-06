import { Module } from '@nestjs/common';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';
import { RedisController } from './controllers/redis/redis.controller';

@Module({
  providers: [RedisCacheService],
  exports: [RedisCacheService],
  controllers: [RedisController],
})
export class RedisCacheModule {}
