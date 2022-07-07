import { Module } from '@nestjs/common';

import { DisqusFetcherModule } from './modules/disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { UserManagerModule } from './modules/user-manager/user-manager.module';

@Module({
  imports: [
    RedisCacheModule,
    MongoModule,
    DisqusFetcherModule,
    UserManagerModule,
  ],
  providers: [],
})
export class AppModule {}
