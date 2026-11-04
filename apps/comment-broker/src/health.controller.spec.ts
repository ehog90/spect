import { ServiceUnavailableException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { Connection } from 'mongoose';

import { HealthController } from './health.controller';
import { RedisCacheService } from './modules/redis-cache/services/redis-cache/redis-cache.service';

describe('HealthController', () => {
  let mongoReadyState = 1;
  let redisReady = true;
  const mongoConnection = {
    get readyState() {
      return mongoReadyState;
    },
  } as Connection;
  const redisCache = {
    isReady: () => redisReady,
  } as unknown as RedisCacheService;
  let controller: HealthController;

  beforeEach(() => {
    mongoReadyState = 1;
    redisReady = true;
    controller = new HealthController(mongoConnection, redisCache);
  });

  it('reports healthy dependencies', () => {
    expect(controller.ready()).toEqual({
      status: 'ok',
      dependencies: { redis: 'up', mongo: 'up' },
    });
  });

  it('reports unavailable when MongoDB is disconnected', () => {
    mongoReadyState = 0;

    expect(() => controller.ready()).toThrow(ServiceUnavailableException);
  });

  it('reports unavailable when Redis is not ready', () => {
    redisReady = false;

    expect(() => controller.ready()).toThrow(ServiceUnavailableException);
  });

  it('reports live without checking dependencies', () => {
    expect(controller.live()).toEqual({ status: 'ok' });
  });
});
