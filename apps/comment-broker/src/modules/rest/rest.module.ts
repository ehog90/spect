import { Module } from '@nestjs/common';
import { SchedulerModule } from '../scheduler/scheduler.module';
import { StatusController } from './controllers/status/status.controller';
import { BackfillController } from './controllers/backfill/backfill.controller';
import { MongoModule } from '../mongo/mongo.module';
import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MessageBrokerModule } from '../message-broker/message-broker.module';
import { DisqusProbeController } from './controllers/disqus-probe/disqus-probe.controller';
import { DefaultController } from './controllers/default/default.controller';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';

@Module({
  controllers: [
    StatusController,
    BackfillController,
    DisqusProbeController,
    DefaultController,
  ],
  imports: [
    SchedulerModule,
    MongoModule,
    DisqusFetcherModule,
    MessageBrokerModule,
    RedisCacheModule,
  ],
})
export class RestModule {}
