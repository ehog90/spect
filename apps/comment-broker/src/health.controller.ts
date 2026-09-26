import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

import { RedisCacheService } from './modules/redis-cache/services/redis-cache/redis-cache.service';

@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly mongoConnection: Connection,
    private readonly redisCache: RedisCacheService,
  ) {}

  @Get('live')
  public live() {
    return { status: 'ok' };
  }

  @Get('ready')
  public async ready() {
    const mongo = this.mongoConnection.readyState === 1;
    let redis = false;

    if (this.redisCache.redisClient?.isReady) {
      try {
        await this.redisCache.redisClient.ping();
        redis = true;
      } catch {
        redis = false;
      }
    }

    const checks = { mongo, redis };
    if (!mongo || !redis) {
      throw new ServiceUnavailableException({ status: 'error', checks });
    }

    return { status: 'ok', checks };
  }
}
