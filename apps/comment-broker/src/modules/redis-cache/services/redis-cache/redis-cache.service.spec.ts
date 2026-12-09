import { getRedisKey, RedisKey } from '@ehog90/spect-entities';
import { Test, TestingModule } from '@nestjs/testing';
import { RedisClientType } from 'redis';
import { vi } from 'vitest';

import { RedisCacheService } from './redis-cache.service';

// Minimal async-iterable SCAN stub: yields the provided keys one at a time,
// mirroring redis@4's `scanIterator` (AsyncIterable<string>).
function scanIteratorOf(keys: string[]) {
  return vi.fn(() => ({
    async *[Symbol.asyncIterator]() {
      for (const key of keys) yield key;
    },
  }));
}

describe('RedisCacheService', () => {
  let service: RedisCacheService;
  let client: {
    scanIterator: ReturnType<typeof vi.fn>;
    mGet: ReturnType<typeof vi.fn>;
    unlink: ReturnType<typeof vi.fn>;
    keys: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    del: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RedisCacheService],
    }).compile();

    service = module.get<RedisCacheService>(RedisCacheService);
    client = {
      scanIterator: vi.fn(),
      mGet: vi.fn(),
      unlink: vi.fn().mockResolvedValue(undefined),
      keys: vi.fn(),
      get: vi.fn(),
      del: vi.fn(),
    };
    service.redisClient = client as unknown as RedisClientType;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getActiveThreads', () => {
    it('scans keys and reads values with MGET instead of blocking KEYS', async () => {
      const keys = [
        getRedisKey(RedisKey.THREAD, 'thread-a'),
        getRedisKey(RedisKey.THREAD, 'thread-b'),
      ];
      client.scanIterator = scanIteratorOf(keys);
      client.mGet.mockResolvedValue(['forum-1', 'forum-2']);

      const result = await service.getActiveThreads();

      expect(client.keys).not.toHaveBeenCalled();
      expect(client.get).not.toHaveBeenCalled();
      expect(client.mGet).toHaveBeenCalledWith(keys);
      expect(result).toEqual([
        { forumId: 'forum-1', threadId: 'thread-a' },
        { forumId: 'forum-2', threadId: 'thread-b' },
      ]);
    });

    it('drops keys that expired between SCAN and MGET (null value)', async () => {
      const keys = [
        getRedisKey(RedisKey.THREAD, 'thread-a'),
        getRedisKey(RedisKey.THREAD, 'thread-b'),
      ];
      client.scanIterator = scanIteratorOf(keys);
      client.mGet.mockResolvedValue([null, 'forum-2']);

      const result = await service.getActiveThreads();

      expect(result).toEqual([{ forumId: 'forum-2', threadId: 'thread-b' }]);
    });
  });

  describe('getCachedCommentKeys', () => {
    it('scans the comment keyspace instead of using KEYS', async () => {
      const keys = [
        getRedisKey(RedisKey.COMMENT, '1'),
        getRedisKey(RedisKey.COMMENT, '2'),
      ];
      client.scanIterator = scanIteratorOf(keys);

      const result = await service.getCachedCommentKeys();

      expect(client.keys).not.toHaveBeenCalled();
      expect(result).toEqual(keys);
    });
  });

  describe('deleteCachedCommentKeys', () => {
    it('deletes scanned keys with UNLINK and returns them', async () => {
      const keys = [
        getRedisKey(RedisKey.COMMENT, '1'),
        getRedisKey(RedisKey.COMMENT, '2'),
      ];
      client.scanIterator = scanIteratorOf(keys);

      const result = await service.deleteCachedCommentKeys();

      expect(client.del).not.toHaveBeenCalled();
      expect(client.unlink).toHaveBeenCalledWith(keys);
      expect(result).toEqual(keys);
    });

    it('does not call UNLINK when there are no keys', async () => {
      client.scanIterator = scanIteratorOf([]);

      const result = await service.deleteCachedCommentKeys();

      expect(client.unlink).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });
  });
});
