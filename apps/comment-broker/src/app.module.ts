import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DisqusFetcherModule } from './modules/disqus-fetcher/disqus-fetcher.module';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { SchedulerModule } from './modules/scheduler/scheduler.module';
import { CommentBrokerModule } from './modules/comment-broker/comment-broker.module';

@Module({
  imports: [
    DisqusFetcherModule,
    RedisCacheModule,
    MongoModule,
    SchedulerModule,
    CommentBrokerModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
