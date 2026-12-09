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

  describe('cache writes', () => {
    const makeUser = (i: number) => ({
      userId: `u${i}`,
      names: { u: `user${i}`, d: `User ${i}` },
      kw: [`keyword${i}`],
      cn: undefined,
      blocked: false,
      label: '',
      about: '',
      li: [],
      lastSeen: new Date(),
      joinDate: new Date(),
      status: 'ok',
      updated: new Date(),
    });

    let batch: {
      set: ReturnType<typeof vi.fn>;
      sAdd: ReturnType<typeof vi.fn>;
      zAdd: ReturnType<typeof vi.fn>;
      exec: ReturnType<typeof vi.fn>;
    };
    let client: { isReady: boolean; multi: ReturnType<typeof vi.fn> };
    let cursor: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      batch = {
        set: vi.fn().mockReturnThis(),
        sAdd: vi.fn().mockReturnThis(),
        zAdd: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue([]),
      };
      client = { isReady: true, multi: vi.fn(() => batch) };
      service.redisClient = client as any;
      cursor = vi.fn();
      (service as any).dao = {
        getAllUsers: vi.fn(() => ({ cursor })),
        getLastUpdatedUsers: vi.fn(() => ({ cursor })),
      };
    });

    const streamOf = (users: unknown[]) => {
      cursor.mockImplementation(async function* () {
        yield* users;
      });
    };

    it('writes users in batches instead of one round-trip per user', async () => {
      const users = Array.from({ length: 1200 }, (_, i) => makeUser(i));
      streamOf(users);

      await service.rebuildCache();

      expect(cursor).toHaveBeenCalledWith({ batchSize: 500 });
      expect(client.multi).toHaveBeenCalledTimes(3);
      expect(batch.exec).toHaveBeenCalledTimes(3);
      expect(batch.set).toHaveBeenCalledTimes(1200);
      expect(batch.sAdd).toHaveBeenCalledTimes(1200);
      expect(batch.set).toHaveBeenCalledWith(
        expect.stringContaining('u0'),
        expect.any(String),
      );
    });

    it('flushes a final partial batch and skips empty rebuilds', async () => {
      streamOf([makeUser(1)]);
      await service.rebuildCache();
      expect(batch.exec).toHaveBeenCalledTimes(1);

      batch.exec.mockClear();
      streamOf([]);
      await service.rebuildCache();
      expect(batch.exec).not.toHaveBeenCalled();
    });

    it('keeps writing the rest of a batch when one user is malformed', async () => {
      const broken = { ...makeUser(2), kw: undefined };
      streamOf([makeUser(1), broken, makeUser(3)]);

      await service.rebuildCache();

      expect(batch.set).toHaveBeenCalledTimes(2);
      expect(batch.exec).toHaveBeenCalledTimes(1);
    });

    it('writes a single updated user in one batch', async () => {
      await service.updateUser('u9', makeUser(9) as any);

      expect(batch.set).toHaveBeenCalledTimes(1);
      expect(batch.exec).toHaveBeenCalledTimes(1);
    });

    it('indexes lastSeen in the activity sorted set', async () => {
      const user = { ...makeUser(4), lastSeen: new Date(1_700_000_000_000) };
      await service.updateUser('u4', user as any);

      expect(batch.zAdd).toHaveBeenCalledWith('user-last-seen', {
        score: 1_700_000_000_000,
        value: 'u4',
      });

      batch.zAdd.mockClear();
      await service.updateUser('u5', { ...makeUser(5), lastSeen: null } as any);
      expect(batch.zAdd).not.toHaveBeenCalled();
    });
  });

  describe('user search', () => {
    let client: {
      isReady: boolean;
      keys: ReturnType<typeof vi.fn>;
      sMembers: ReturnType<typeof vi.fn>;
      zmScore: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      client = {
        isReady: true,
        keys: vi.fn(),
        sMembers: vi.fn(),
        zmScore: vi.fn(),
      };
      service.redisClient = client as any;
    });

    it('ranks by matched keyword count, then by most recent activity', async () => {
      client.keys.mockResolvedValueOnce(['K.john', 'K.johnny']);
      client.sMembers.mockImplementation(async (key: string) =>
        key === 'K.john' ? ['old', 'new', 'both', 'unknown'] : ['both'],
      );
      client.zmScore.mockImplementation(async (_key: string, ids: string[]) =>
        ids.map((id) => ({ old: 100, new: 300, both: 50 })[id] ?? null),
      );

      const { userIds } = await service.searchForUsers('john');

      expect(userIds).toEqual(['both', 'new', 'old', 'unknown']);
      expect(client.zmScore).toHaveBeenCalledTimes(1);
    });

    it('ranks custom name matches before other names, then the rest', async () => {
      client.keys.mockImplementation(async (pattern: string) =>
        pattern.startsWith('K.') ? ['K.john'] : [pattern.replace('*', '')],
      );
      client.sMembers.mockImplementation(async (key: string) => {
        if (key === 'K.john') return ['plain', 'other', 'custom'];
        if (key === 'CN.john') return ['custom'];
        if (key === 'ON.john') return ['other'];
        return [];
      });
      client.zmScore.mockImplementation(async (_key: string, ids: string[]) =>
        ids.map((id) => ({ plain: 900, other: 500, custom: 100 })[id] ?? null),
      );

      const { userIds } = await service.searchForUsers('john');

      expect(userIds).toEqual(['custom', 'other', 'plain']);
    });

    it('skips the activity lookup when nothing matches', async () => {
      client.keys.mockResolvedValueOnce([]);

      await expect(service.searchForUsers('nobody')).resolves.toEqual({
        userIds: [],
        keys: [],
      });
      expect(client.zmScore).not.toHaveBeenCalled();
    });
  });

  describe('bulk user lookup', () => {
    let client: { isReady: boolean; mGet: ReturnType<typeof vi.fn> };

    beforeEach(() => {
      client = { isReady: true, mGet: vi.fn() };
      service.redisClient = client as any;
    });

    it('fetches all users with a single MGET and drops missing ones', async () => {
      client.mGet.mockResolvedValueOnce([
        JSON.stringify({ un: 'a' }),
        null,
        JSON.stringify({ un: 'c' }),
      ]);

      const users = await service.getUsers(['a', 'b', 'c']);

      expect(client.mGet).toHaveBeenCalledTimes(1);
      expect(client.mGet).toHaveBeenCalledWith([
        expect.stringContaining('a'),
        expect.stringContaining('b'),
        expect.stringContaining('c'),
      ]);
      expect(users).toEqual([
        ['a', { un: 'a' }],
        ['c', { un: 'c' }],
      ]);
    });

    it('skips Redis entirely for an empty request', async () => {
      await expect(service.getUsers([])).resolves.toEqual([]);
      expect(client.mGet).not.toHaveBeenCalled();
    });
  });
});
