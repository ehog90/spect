import { describe, expect, it } from 'vitest';

import {
  activityScore,
  compareRank,
  outranks,
  parseBucketStart,
  rankThread,
} from './thread-activity';

const NOW = Date.UTC(2026, 10, 4, 10, 0, 0);
const MIN = 60 * 1000;
const bucketAt = (minutesAgo: number) => String(NOW - minutesAgo * MIN);

describe('thread-activity', () => {
  describe('parseBucketStart', () => {
    it('accepts epoch seconds, epoch milliseconds and date strings', () => {
      expect(parseBucketStart('1700000000')).toBe(1_700_000_000_000);
      expect(parseBucketStart('1700000000000')).toBe(1_700_000_000_000);
      expect(parseBucketStart('2026-11-04T09:50:00.000Z')).toBe(
        Date.UTC(2026, 10, 4, 9, 50),
      );
      expect(parseBucketStart('garbage')).toBeUndefined();
    });
  });

  describe('activityScore', () => {
    it('is zero without stats', () => {
      expect(activityScore(undefined, NOW)).toBe(0);
      expect(activityScore({}, NOW)).toBe(0);
    });

    it('weighs comments above votes', () => {
      const comments = activityScore({ [bucketAt(5)]: { c: 4 } }, NOW);
      const votes = activityScore({ [bucketAt(5)]: { v: 4 } }, NOW);
      expect(comments).toBeGreaterThan(votes);
      expect(votes).toBeGreaterThan(0);
    });

    it('decays with age and ignores buckets outside the window', () => {
      const recent = activityScore({ [bucketAt(10)]: { c: 10 } }, NOW);
      const older = activityScore({ [bucketAt(70)]: { c: 10 } }, NOW);
      const expired = activityScore({ [bucketAt(180)]: { c: 10 } }, NOW);
      expect(recent).toBeGreaterThan(older);
      expect(older).toBeGreaterThan(0);
      expect(expired).toBe(0);
    });

    it('ignores invalid buckets and values', () => {
      expect(
        activityScore(
          { nope: { c: 5 }, [bucketAt(5)]: { c: -3, v: NaN } },
          NOW,
        ),
      ).toBe(0);
    });

    it('prefers steady recent activity over one old burst', () => {
      const steady = activityScore(
        { [bucketAt(5)]: { c: 5 }, [bucketAt(15)]: { c: 5 } },
        NOW,
      );
      const burst = activityScore({ [bucketAt(100)]: { c: 12 } }, NOW);
      expect(steady).toBeGreaterThan(burst);
    });
  });

  describe('ranking', () => {
    it('ranks active threads above newer quiet ones', () => {
      const active = rankThread(
        { [bucketAt(5)]: { c: 30 } },
        NOW - 5 * 60 * MIN,
        NOW,
      );
      const fresh = rankThread(undefined, NOW - MIN, NOW);
      expect(compareRank(active, fresh)).toBeLessThan(0);
    });

    it('lets a brand new thread compete with a quiet one', () => {
      const fresh = rankThread(undefined, NOW - MIN, NOW);
      const quiet = rankThread(undefined, NOW - 6 * 60 * MIN, NOW);
      expect(outranks(fresh, quiet)).toBe(true);
    });

    it('falls back to creation time for equal scores', () => {
      const newer = rankThread(undefined, NOW - 48 * 60 * MIN, NOW);
      const older = rankThread(undefined, NOW - 72 * 60 * MIN, NOW);
      expect(compareRank(newer, older)).toBeLessThan(0);
      expect(outranks(newer, older)).toBe(true);
      expect(outranks(older, newer)).toBe(false);
    });

    it('requires a margin to replace a stream with real activity', () => {
      const incumbent = rankThread(
        { [bucketAt(5)]: { c: 10 } },
        undefined,
        NOW,
      );
      const slightlyBetter = { score: incumbent.score + 1 };
      const clearlyBetter = { score: incumbent.score + 5 };
      expect(outranks(slightlyBetter, incumbent)).toBe(false);
      expect(outranks(clearlyBetter, incumbent)).toBe(true);
    });
  });
});
