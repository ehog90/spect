import { SpectKafkaModule } from '@ehog90/spect-kafka';
import { Module } from '@nestjs/common';

import { HealthController } from './health.controller';
import { DisqusFetcherModule } from './modules/disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from './modules/mongo/mongo.module';
import { RedisCacheModule } from './modules/redis-cache/redis-cache.module';
import { UserManagerModule } from './modules/user-manager/user-manager.module';

@Module({
  imports: [
    SpectKafkaModule.forRoot({ clientId: 'spect-user-worker' }),
    RedisCacheModule,
    MongoModule,
    DisqusFetcherModule,
    UserManagerModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
