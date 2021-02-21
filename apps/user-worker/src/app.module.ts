import { Module } from '@nestjs/common';
import { RedisCacheModule } from './redis-cache/redis-cache.module';

@Module({
  imports: [RedisCacheModule],
  providers: [],
})
export class AppModule {}
