import { User } from '@ehog90/spect-entities/mongo';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DaoService } from './dao.service';

describe('DaoService', () => {
  let service: DaoService;
  let aggregate: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    aggregate = vi.fn();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DaoService,
        { provide: getModelToken(User.name), useValue: { aggregate } },
      ],
    }).compile();

    service = module.get<DaoService>(DaoService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getOutdatedUsers', () => {
    const now = new Date('2026-11-07T12:00:00.000Z');
    const daysAgo = (days: number) =>
      new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const stale = (days: number) => ({
      $or: [
        { updated: { $exists: false } },
        { updated: { $lte: daysAgo(days) } },
      ],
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
          $and: [
            { $or: [{ lastSeen: null }, { lastSeen: { $lt: daysAgo(180) } }] },
            stale(30),
          ],
        },
      ]);
    });

    it('never refreshes a tier more often than the requested hours', () => {
      const match = matchFor(24 * 14);

      expect(match.$or[0].$and[1]).toEqual(stale(14));
      expect(match.$or[1].$and[1]).toEqual(stale(14));
      expect(match.$or[2].$and[1]).toEqual(stale(30));
    });
  });
});
