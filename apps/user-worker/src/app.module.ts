import { Module } from '@nestjs/common';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { RestModule } from './modules/rest/rest.module';

@Module({
  imports: [RedisCacheModule, MongoModule, RestModule],
  providers: [],
})
export class AppModule {}
