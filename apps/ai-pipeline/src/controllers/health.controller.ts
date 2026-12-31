import { KafkaClientService } from '@ehog90/spect-kafka';
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly mongoConnection: Connection,
    private readonly kafkaClient: KafkaClientService,
  ) {}

  @Get('ready')
  ready() {
    const mongo = this.mongoConnection.readyState === 1;
    const kafka = this.kafkaClient.health().healthy;
    const response = {
      status: mongo && kafka ? 'ok' : 'unavailable',
      dependencies: {
        mongo: mongo ? 'up' : 'down',
        kafka: kafka ? 'up' : 'down',
      },
    };
    if (response.status !== 'ok') {
      throw new ServiceUnavailableException(response);
    }
    return response;
  }
}
