import { Global, Module } from '@nestjs/common';

import { KafkaService } from './services/kafka/kafka.service';

@Global()
@Module({
  providers: [KafkaService],
  exports: [KafkaService],
})
export class KafkaModule {}
