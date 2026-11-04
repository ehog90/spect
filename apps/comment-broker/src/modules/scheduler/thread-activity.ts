import { ThreadStat } from '@ehog90/spect-entities/mongo';

import { hours, minutes } from '../../utils/time';

export type ThreadStats = Record<string, ThreadStat>;

export interface ThreadRank {
  score: number;
  createdAt?: number;
}

export const BUCKET_MS = minutes(10, 'MS');
// Buckets older than this are ignored.
export const ACTIVITY_WINDOW_MS = hours(2, 'MS');
// Activity loses half of its weight every 30 minutes.
export const ACTIVITY_HALF_LIFE_MS = minutes(30, 'MS');
// A vote is a weaker signal than a comment.
export const VOTE_WEIGHT = 0.25;
// A brand new thread is worth this many "fresh comments" and fades with the half-life below,
// so a new thread can compete before its first stat bucket exists.
export const FRESHNESS_BONUS = 3;
export const FRESHNESS_HALF_LIFE_MS = hours(1, 'MS');
// A thread must be this much better to replace a running stream (prevents flapping).
export const SWITCH_MARGIN = 2;
const SCORE_EPSILON = 1e-6;

const decay = (ageMs: number, halfLifeMs: number) =>
  Math.pow(0.5, Math.max(0, ageMs) / halfLifeMs);

const positive = (value: number | undefined) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

// Bucket keys are accepted as epoch seconds, epoch milliseconds or any Date.parse-able string.
export function parseBucketStart(key: string): number | undefined {
  const parsed = /^\d+$/.test(key) ? Number(key) : Date.parse(key);
  if (!Number.isFinite(parsed)) return undefined;
  return /^\d+$/.test(key) && parsed < 1e11 ? parsed * 1000 : parsed;
}

// Recency-weighted comment and vote volume over the last couple of hours.
export function activityScore(
  stats: ThreadStats | undefined,
  now: number,
): number {
  if (!stats) return 0;
  let score = 0;
  for (const [key, stat] of Object.entries(stats)) {
    const start = parseBucketStart(key);
    if (start === undefined || !stat) continue;
    const age = now - Math.min(start + BUCKET_MS, now);
    if (age > ACTIVITY_WINDOW_MS) continue;
    const volume = positive(stat.c) + VOTE_WEIGHT * positive(stat.v);
    score += volume * decay(age, ACTIVITY_HALF_LIFE_MS);
  }
  return score;
}

export function rankThread(
  stats: ThreadStats | undefined,
  createdAt: number | undefined,
  now: number,
): ThreadRank {
  const freshness =
    createdAt === undefined
      ? 0
      : FRESHNESS_BONUS * decay(now - createdAt, FRESHNESS_HALF_LIFE_MS);
  return { score: activityScore(stats, now) + freshness, createdAt };
}

// Negative when `a` ranks higher: higher score first, then the newer thread.
export function compareRank(a: ThreadRank, b: ThreadRank): number {
  const diff = b.score - a.score;
  if (Math.abs(diff) > SCORE_EPSILON) return diff;
  return (b.createdAt ?? -Infinity) - (a.createdAt ?? -Infinity) || 0;
}

// True when `candidate` is worth stopping `incumbent` for.
export function outranks(candidate: ThreadRank, incumbent: ThreadRank) {
  const diff = candidate.score - incumbent.score;
  if (diff > SWITCH_MARGIN) return true;
  if (Math.abs(diff) > SCORE_EPSILON) return false;
  return (
    (candidate.createdAt ?? -Infinity) > (incumbent.createdAt ?? -Infinity)
  );
}
