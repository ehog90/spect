import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';
import { KafkaModule } from './kafka/kafka.module.js';
import { ActiveUsersModule } from './modules/active-users/active-users.module.js';

@Module({
  imports: [HealthModule, KafkaModule, ActiveUsersModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
