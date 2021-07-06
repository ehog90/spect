import { Module } from '@nestjs/common';
import { AppService } from './app.service';
import { DisqusFetcherModule } from './modules/disqus-fetcher/disqus-fetcher.module';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { SchedulerModule } from './modules/scheduler/scheduler.module';
import { MessageBrokerModule } from './modules/message-broker/message-broker.module';

@Module({
  imports: [
    DisqusFetcherModule,
    RedisCacheModule,
    MongoModule,
    SchedulerModule,
    MessageBrokerModule,
  ],
  providers: [AppService],
})
export class AppModule {}
