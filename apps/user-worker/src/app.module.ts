import { Module } from '@nestjs/common';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { RestModule } from './modules/rest/rest.module';
import { DisqusFetcherModule } from './modules/disqus-fetcher/disqus-fetcher.module';

@Module({
  imports: [RedisCacheModule, MongoModule, RestModule, DisqusFetcherModule],
  providers: [],
})
export class AppModule {}
