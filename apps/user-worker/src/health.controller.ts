import { KafkaClientService } from '@ehog90/spect-kafka';
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

import { RedisCacheService } from './modules/redis-cache/services/redis-cache/redis-cache.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly redisCacheService: RedisCacheService,
    @InjectConnection() private readonly mongoConnection: Connection,
    private readonly kafkaClient: KafkaClientService,
  ) {}

  @Get('live')
  public live() {
    return { status: 'ok' };
  }

  @Get('ready')
  public ready() {
    const redisReady = this.redisCacheService.isReady();
    const mongoReady = this.mongoConnection.readyState === 1;
    // Every consumer has joined its group and every producer is connected.
    const kafkaReady = this.kafkaClient.health().healthy;
    const status =
      redisReady && mongoReady && kafkaReady ? 'ok' : 'unavailable';
    const response = {
      status,
      dependencies: {
        redis: redisReady ? 'up' : 'down',
        mongo: mongoReady ? 'up' : 'down',
        kafka: kafkaReady ? 'up' : 'down',
      },
    };

    if (status !== 'ok') {
      throw new ServiceUnavailableException(response);
    }

    return response;
  }
}
