import { Module } from '@nestjs/common';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { CacheController } from './controllers/cache/cache.controller';
import { UserUpdateController } from './controllers/user-update/user-update.controller';

@Module({
  controllers: [CacheController, UserUpdateController],
  imports: [RedisCacheModule],
})
export class RestModule {}
