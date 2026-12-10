import { Module } from '@nestjs/common';
import { SpectKafkaModule } from '@ehog90/spect-kafka';
import { HealthModule } from './health/health.module.js';
import { KafkaModule } from './kafka/kafka.module.js';
import { ActiveUsersModule } from './modules/active-users/active-users.module.js';

@Module({
  imports: [
    SpectKafkaModule.forRoot({
      clientId: 'spect-comment-stream',
      defaultGroupId: 'spect-comment-stream',
    }),
    HealthModule,
    KafkaModule,
    ActiveUsersModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
