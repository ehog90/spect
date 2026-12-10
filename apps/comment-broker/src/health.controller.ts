import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Connection } from 'mongoose';

import { KafkaProducerService } from './modules/kafka/services/kafka-producer/kafka-producer.service';

import { HealthResponseDto, LiveResponseDto } from './health-response.dto';
import { RedisCacheService } from './modules/redis-cache/services/redis-cache/redis-cache.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly mongoConnection: Connection,
    private readonly redisCache: RedisCacheService,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe' })
  @ApiOkResponse({ type: LiveResponseDto })
  public live(): LiveResponseDto {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({
    summary: 'Readiness probe — checks Redis, MongoDB and Kafka connectivity',
  })
  @ApiOkResponse({ type: HealthResponseDto })
  @ApiServiceUnavailableResponse({
    type: HealthResponseDto,
    description: 'One or more dependencies are down',
  })
  public ready(): HealthResponseDto {
    const redisReady = this.redisCache.isReady();
    const mongoReady = this.mongoConnection.readyState === 1;
    const kafkaReady = this.kafkaProducer.isConnected();
    const status =
      redisReady && mongoReady && kafkaReady ? 'ok' : 'unavailable';
    const response = {
      status,
      dependencies: {
        redis: redisReady ? 'up' : 'down',
        mongo: mongoReady ? 'up' : 'down',
        kafka: kafkaReady ? 'up' : 'down',
      },
    } as HealthResponseDto;

    if (status !== 'ok') {
      throw new ServiceUnavailableException(response);
    }

    return response;
  }
}
