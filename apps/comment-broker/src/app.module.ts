import { SpectKafkaModule } from '@ehog90/spect-kafka';
import { Module } from '@nestjs/common';

import { AppService } from './app.service';
import { HealthController } from './health.controller';
import { ActiveUsersModule } from './modules/active-users/active-users.module';
import { DisqusFetcherModule } from './modules/disqus-fetcher/disqus-fetcher.module';
import { EnricherModule } from './modules/enricher/enricher.module';
import { KafkaModule } from './modules/kafka/kafka.module';
import { MessageBrokerModule } from './modules/message-broker/message-broker.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { SchedulerModule } from './modules/scheduler/scheduler.module';
import { UserWorkerModule } from './modules/user-worker/user-worker.module';

@Module({
  imports: [
    SpectKafkaModule.forRoot({ clientId: 'spect-comment-broker' }),
    KafkaModule,
    DisqusFetcherModule,
    RedisCacheModule,
    MongoModule,
    SchedulerModule,
    MessageBrokerModule,
    EnricherModule,
    UserWorkerModule,
    ActiveUsersModule,
  ],
  providers: [AppService],
  controllers: [HealthController],
})
export class AppModule {}
