import { ServiceUnavailableException } from '@nestjs/common';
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
  const ping = jest.fn().mockResolvedValue('PONG');
  const redisCache = {
    redisClient: {
      get isReady() {
        return redisReady;
      },
      ping,
    },
  } as unknown as RedisCacheService;
  let controller: HealthController;

  beforeEach(() => {
    mongoReadyState = 1;
    redisReady = true;
    ping.mockResolvedValue('PONG');
    controller = new HealthController(mongoConnection, redisCache);
  });

  it('reports healthy dependencies', async () => {
    await expect(controller.ready()).resolves.toEqual({
      status: 'ok',
      checks: { mongo: true, redis: true },
    });
  });

  it('reports unavailable when MongoDB is disconnected', async () => {
    mongoReadyState = 0;

    await expect(controller.ready()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('reports unavailable when Redis ping fails', async () => {
    ping.mockRejectedValue(new Error('offline'));

    await expect(controller.ready()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('reports live without checking dependencies', () => {
    expect(controller.live()).toEqual({ status: 'ok' });
  });
});
