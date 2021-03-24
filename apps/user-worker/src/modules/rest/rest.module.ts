import { Module } from '@nestjs/common';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { CacheController } from './controllers/cache/cache.controller';
import { UserUpdateController } from './controllers/user-update/user-update.controller';
import { DefaultController } from './controllers/default/default.controller';

@Module({
  controllers: [CacheController, UserUpdateController, DefaultController],
  imports: [RedisCacheModule],
})
export class RestModule {}
