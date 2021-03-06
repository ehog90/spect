import { Module } from '@nestjs/common';
import { RedisCacheService } from './services/redis-cache/redis-cache.service';

@Module({
  providers: [RedisCacheService],
  exports: [RedisCacheService],
})
export class RedisCacheModule {}
