import { Module } from '@nestjs/common';
import { AppService } from './app.service';
import { DisqusFetcherModule } from './modules/disqus-fetcher/disqus-fetcher.module';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { SchedulerModule } from './modules/scheduler/scheduler.module';
import { CommentBrokerModule } from './modules/comment-broker/comment-broker.module';
import { RestModule } from './modules/rest/rest.module';

@Module({
  imports: [
    DisqusFetcherModule,
    RedisCacheModule,
    MongoModule,
    SchedulerModule,
    CommentBrokerModule,
    RestModule,
  ],
  providers: [AppService],
})
export class AppModule {}
