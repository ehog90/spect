import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from './redis-cache.service';

describe('CacheBuilderService', () => {
  let service: RedisCacheService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RedisCacheService, { provide: DaoService, useValue: {} }],
    }).compile();

    service = module.get<RedisCacheService>(RedisCacheService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('fetch marker', () => {
    let client: {
      isReady: boolean;
      exists: ReturnType<typeof vi.fn>;
      set: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      client = {
        isReady: true,
        exists: vi.fn().mockResolvedValue(1),
        set: vi.fn().mockResolvedValue('OK'),
      };
      service.redisClient = client as any;
    });

    it('reports a marker that exists', async () => {
      await expect(service.hasRecentFetch('u1')).resolves.toBe(true);
      expect(client.exists).toHaveBeenCalledWith('user-fetched:u1');
    });

    it('reports no marker when Redis is not ready or fails', async () => {
      client.exists.mockResolvedValueOnce(0);
      await expect(service.hasRecentFetch('u1')).resolves.toBe(false);

      client.exists.mockRejectedValueOnce(new Error('boom'));
      await expect(service.hasRecentFetch('u1')).resolves.toBe(false);

      client.isReady = false;
      await expect(service.hasRecentFetch('u1')).resolves.toBe(false);
      expect(client.exists).toHaveBeenCalledTimes(2);
    });

    it('writes the marker with a millisecond TTL', async () => {
      await service.markFetched('u1', 1500.2);

      expect(client.set).toHaveBeenCalledWith('user-fetched:u1', '1', {
        PX: 1501,
      });
    });

    it('swallows write failures and skips useless writes', async () => {
      client.set.mockRejectedValueOnce(new Error('boom'));
      await expect(service.markFetched('u1', 1000)).resolves.toBeUndefined();

      await service.markFetched('u1', 0);
      client.isReady = false;
      await service.markFetched('u1', 1000);

      expect(client.set).toHaveBeenCalledTimes(1);
    });
  });
});
