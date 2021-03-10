import { Module } from '@nestjs/common';
import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from '../mongo/mongo.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { UserManagerService } from './services/user-manager/user-manager.service';

@Module({
  providers: [UserManagerService],
  imports: [MongoModule, RedisCacheModule, DisqusFetcherModule],
  exports: [UserManagerService],
})
export class UserManagerModule {}
