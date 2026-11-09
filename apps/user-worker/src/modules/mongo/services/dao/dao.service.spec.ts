import { User } from '@ehog90/spect-entities';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DisqusUser } from '../../../disqus-fetcher/entities/user.types';
import { DaoService } from './dao.service';

describe('DaoService', () => {
  let service: DaoService;
  let aggregate: ReturnType<typeof vi.fn>;
  let updateOne: ReturnType<typeof vi.fn>;
  let createIndex: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    aggregate = vi
      .fn()
      .mockReturnValue({ exec: vi.fn().mockResolvedValue([]) });
    updateOne = vi.fn().mockResolvedValue({});
    createIndex = vi.fn().mockResolvedValue('index');
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DaoService,
        {
          provide: getModelToken(User.name),
          useValue: { aggregate, updateOne, collection: { createIndex } },
        },
      ],
    }).compile();

    service = module.get<DaoService>(DaoService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('outdated users index', () => {
    const outdatedIndex = { updated: 1, lastSeen: 1, status: 1, userId: 1 };

    it('ensures the index and hints both outdated users queries to it', async () => {
      await service.onModuleInit();
      expect(createIndex).toHaveBeenCalledWith(outdatedIndex);

      await service.getOutdatedUsers(24);
      expect(aggregate.mock.calls.at(-1)[1]).toEqual({ hint: outdatedIndex });

      aggregate.mockResolvedValueOnce([]);
      await service.countOutdatedUsers(24);
      expect(aggregate.mock.calls.at(-1)[1]).toEqual({ hint: outdatedIndex });
    });

    it('does not hint an index that could not be created', async () => {
      createIndex.mockRejectedValueOnce(new Error('userId failed'));
      createIndex.mockRejectedValueOnce(new Error('boom'));
      await service.onModuleInit();

      await service.getOutdatedUsers(24);
      expect(aggregate.mock.calls.at(-1)[1]).toEqual({});
    });
  });

  describe('getOutdatedUsers', () => {
    const now = new Date('2026-11-07T12:00:00.000Z');
    const daysAgo = (days: number) =>
      new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const stale = (days: number) => ({
      updated: { $lte: daysAgo(days) },
    });
    const matchFor = (hours: number) => {
      service.getOutdatedUsers(hours);
      return aggregate.mock.calls.at(-1)[0][0].$match;
    };

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(now);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('skips deleted users and uses one branch per last-seen tier', () => {
      const match = matchFor(24);

      expect(match.status).toEqual({ $ne: 'DELETED' });
      expect(match.$or).toEqual([
        { $and: [{ lastSeen: { $gte: daysAgo(30) } }, stale(1)] },
        {
          $and: [
            { lastSeen: { $lt: daysAgo(30), $gte: daysAgo(180) } },
            stale(7),
          ],
        },
        {
          $and: [{ lastSeen: { $lt: daysAgo(180) } }, stale(30)],
        },
      ]);
    });

    it('caps the returned users when a limit is given', async () => {
      await service.getOutdatedUsers(24, 500);

      const pipeline = aggregate.mock.calls.at(-1)[0];
      expect(pipeline.at(-1)).toEqual({ $limit: 500 });
    });

    it('never refreshes a tier more often than the requested hours', () => {
      const match = matchFor(24 * 14);

      expect(match.$or[0].$and[1]).toEqual(stale(14));
      expect(match.$or[1].$and[1]).toEqual(stale(14));
      expect(match.$or[2].$and[1]).toEqual(stale(30));
    });
  });

  describe('countOutdatedUsers', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-07T12:00:00.000Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('counts the same users as getOutdatedUsers', async () => {
      aggregate.mockResolvedValueOnce([{ count: 3 }]);

      await expect(service.countOutdatedUsers(24)).resolves.toBe(3);
      const [countPipeline] = aggregate.mock.calls.at(-1);

      await service.getOutdatedUsers(24);
      const [outdatedPipeline] = aggregate.mock.calls.at(-1);
      expect(countPipeline[0]).toEqual(outdatedPipeline[0]);
      expect(countPipeline[1]).toEqual({ $count: 'count' });
    });

    it('returns 0 when no user is outdated', async () => {
      aggregate.mockResolvedValueOnce([]);

      await expect(service.countOutdatedUsers(24)).resolves.toBe(0);
    });
  });

  describe('updateUserStatistics', () => {
    it('sets updated to Date(0) only when the upsert creates the user', async () => {
      await service.updateUserStatistics({
        forumId: 'f1',
        commentBody: {
          time: '2026-11-07T15:30:00.000Z',
          author: { userId: 'u1', displayName: 'Display', userName: 'user' },
        },
      } as never);

      const [filter, update, options] = updateOne.mock.calls[0];
      expect(filter).toEqual({ userId: 'u1' });
      expect(update.$setOnInsert).toEqual({ updated: new Date(0) });
      expect(update.$set.updated).toBeUndefined();
      expect(options).toEqual({ upsert: true });
    });
  });

  describe('upsertUser', () => {
    const disqusUser = {
      name: 'Display',
      username: 'user',
      about: 'about',
      joinedAt: '2020-01-01T00:00:00.000Z',
      reputation: 10,
      reputationLabel: 'Label',
      numLikesReceived: 3,
      numPosts: 4,
    } as unknown as DisqusUser;

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-07T15:30:00.000Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('stores the latest benchmark in bm without pushing into the metadata update', async () => {
      await service.upsertUser('u1', 'ALIVE' as never, disqusUser);

      const [filter, update, options] = updateOne.mock.calls[0];
      expect(filter).toEqual({ userId: 'u1' });
      expect(update.$set.bm).toEqual({
        d: new Date('2026-11-07T15:30:00.000Z'),
        r: 10,
        l: 'Label',
        lc: 3,
        pc: 4,
      });
      expect(update.$push).toBeUndefined();
      expect(options).toEqual({ upsert: true });
    });

    it('sets lastSeen to Date(0) only when the upsert creates the user', async () => {
      await service.upsertUser('u1', 'ALIVE' as never, disqusUser);
      await service.upsertUser('u2', 'DELETED' as never, null);

      for (const call of [0, 2]) {
        const update = updateOne.mock.calls[call][1];
        expect(update.$setOnInsert).toEqual({ lastSeen: new Date(0) });
        expect(update.$set.lastSeen).toBeUndefined();
      }
    });

    it('appends the benchmark to bh and removes earlier entries from the same UTC day', async () => {
      await service.upsertUser('u1', 'ALIVE' as never, disqusUser);

      const [filter, pipeline, options] = updateOne.mock.calls[1];
      expect(filter).toEqual({ userId: 'u1' });
      expect(options).toEqual({ updatePipeline: true });
      const filterStage = pipeline[0].$set.bh.$filter;
      expect(filterStage.input.$concatArrays[0]).toEqual({
        $ifNull: ['$bh', []],
      });
      expect(filterStage.cond).toEqual({
        $not: [
          {
            $anyElementTrue: [
              {
                $map: {
                  input: filterStage.input,
                  as: 'other',
                  in: {
                    $and: [
                      {
                        $eq: [
                          {
                            $dateToString: {
                              format: '%Y-%m-%d',
                              date: '$$other.d',
                            },
                          },
                          {
                            $dateToString: {
                              format: '%Y-%m-%d',
                              date: '$$entry.d',
                            },
                          },
                        ],
                      },
                      { $gt: ['$$other.d', '$$entry.d'] },
                    ],
                  },
                },
              },
            ],
          },
        ],
      });
      const concat = filterStage.input.$concatArrays;
      expect(concat[1]).toEqual([
        {
          $literal: {
            d: new Date('2026-11-07T15:30:00.000Z'),
            r: 10,
            l: 'Label',
            lc: 3,
            pc: 4,
          },
        },
      ]);
    });

    it('only updates the metadata when Disqus returned no user', async () => {
      await service.upsertUser('u1', 'DELETED' as never, null as never);

      expect(updateOne).toHaveBeenCalledTimes(1);
      expect(updateOne.mock.calls[0][1]).toEqual({
        $set: {
          status: 'DELETED',
          updated: new Date('2026-11-07T15:30:00.000Z'),
        },
        $setOnInsert: { lastSeen: new Date(0) },
      });
    });
  });
});
