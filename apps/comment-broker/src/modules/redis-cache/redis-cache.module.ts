import { Module } from '@nestjs/common';

import { RedisController } from './controllers/redis/redis.controller';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';

@Module({
  providers: [RedisCacheService],
  exports: [RedisCacheService],
  controllers: [RedisController],
})
export class RedisCacheModule {}
