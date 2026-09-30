import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';
import { KafkaModule } from './kafka/kafka.module.js';

@Module({
  imports: [HealthModule, KafkaModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
