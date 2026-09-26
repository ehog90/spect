import { Controller, Get, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

import { RedisCacheService } from './modules/redis-cache/services/redis-cache/redis-cache.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly redisCacheService: RedisCacheService,
    @InjectConnection() private readonly mongoConnection: Connection,
  ) {}

  @Get('live')
  public live() {
    return { status: 'ok' };
  }

  @Get('ready')
  public ready() {
    const redisReady = this.redisCacheService.isReady();
    const mongoReady = this.mongoConnection.readyState === 1;
    const status = redisReady && mongoReady ? 'ok' : 'unavailable';
    const response = {
      status,
      dependencies: {
        redis: redisReady ? 'up' : 'down',
        mongo: mongoReady ? 'up' : 'down',
      },
    };

    if (status !== 'ok') {
      throw new ServiceUnavailableException(response);
    }

    return response;
  }
}