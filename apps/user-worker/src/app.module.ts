import { Module } from '@nestjs/common';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { DisqusFetcherModule } from './modules/disqus-fetcher/disqus-fetcher.module';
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
