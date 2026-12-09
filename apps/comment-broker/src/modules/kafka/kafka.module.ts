import { Module } from '@nestjs/common';

import { KafkaProducerService } from './services/kafka-producer/kafka-producer.service';

@Module({
  providers: [KafkaProducerService],
  exports: [KafkaProducerService],
})
export class KafkaModule {}
