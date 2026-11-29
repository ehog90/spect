import { Injectable, Logger } from '@nestjs/common';

import type { DisqusBlockChangeMessage } from '@spect-user-worker/types/user.type';
import { RedisCacheService } from '../redis-cache/redis-cache.service';

// Sorted set: member = userId, score = expiry (epoch ms). Shared by every user-worker replica.
export const DISQUS_BLOCK_EXPIRY_KEY = 'disqus-block-expiry';
export const DISQUS_BLOCK_CHANGED_CHANNEL = 'spect:disqus-block-changed';
const RECONCILE_LOCK_KEY = 'disqus-block-expiry:reconcile-lock';

// Reads and removes the due members in one atomic step. Redis runs scripts one at a time,
// so a member is returned to exactly one caller even when every replica polls at once.
// Only members still due at script time are removed: a re-block that moved the score later is left alone.
const CLAIM_DUE_SCRIPT = `
local due = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1], 'LIMIT', 0, tonumber(ARGV[2]))
if #due > 0 then
  redis.call('ZREM', KEYS[1], unpack(due))
end
return due
`;

@Injectable()
export class DisqusBlockExpiryStoreService {
  private readonly logger = new Logger(DisqusBlockExpiryStoreService.name);

  constructor(private readonly redisCacheService: RedisCacheService) {}

  private get client() {
    return this.redisCacheService.redisClient;
  }

  // Overwrites any existing expiry of the user.
  public async schedule(userId: string, until: Date): Promise<void> {
    await this.client.zAdd(DISQUS_BLOCK_EXPIRY_KEY, {
      score: until.getTime(),
      value: userId,
    });
    this.logger.debug(
      `🗓️ Expiry scheduled for ${userId} at ${until.toISOString()}`,
    );
  }

  // Only adds users without a scheduled expiry; returns how many were added.
  public async scheduleMissing(
    entries: { userId: string; until: Date }[],
  ): Promise<number> {
    if (entries.length === 0) {
      return 0;
    }
    return this.client.zAdd(
      DISQUS_BLOCK_EXPIRY_KEY,
      entries.map(({ userId, until }) => ({
        score: until.getTime(),
        value: userId,
      })),
      { NX: true },
    );
  }

  public async cancel(userId: string): Promise<void> {
    const removed = await this.client.zRem(DISQUS_BLOCK_EXPIRY_KEY, userId);
    if (removed > 0) {
      this.logger.debug(`🗑️ Scheduled expiry of ${userId} cancelled`);
    }
  }

  public async getExpiry(userId: string): Promise<Date | null> {
    const score = await this.client.zScore(DISQUS_BLOCK_EXPIRY_KEY, userId);
    return score == null ? null : new Date(score);
  }

  // The returned user ids belong to this replica alone; nobody else will receive them.
  public async claimDue(now: Date, limit: number): Promise<string[]> {
    const claimed = (await this.client.eval(CLAIM_DUE_SCRIPT, {
      keys: [DISQUS_BLOCK_EXPIRY_KEY],
      arguments: [String(now.getTime()), String(limit)],
    })) as string[];
    return claimed ?? [];
  }

  // Short-lived lock so only one replica re-seeds the schedule from MongoDB per period.
  public async tryAcquireReconcileLock(
    owner: string,
    ttlMs: number,
  ): Promise<boolean> {
    const result = await this.client.set(RECONCILE_LOCK_KEY, owner, {
      NX: true,
      PX: ttlMs,
    });
    return result === 'OK';
  }

  public isReady(): boolean {
    return this.redisCacheService.isReady();
  }

  // A failed publish is logged, not thrown: the block change is already stored in MongoDB.
  public async publishChange(message: DisqusBlockChangeMessage): Promise<void> {
    if (!this.isReady()) {
      this.logger.warn(
        `📵 Disqus block change not published (Redis down): ${message}`,
      );
      return;
    }
    try {
      await this.client.publish(DISQUS_BLOCK_CHANGED_CHANNEL, message);
      this.logger.log(
        `📣 Published ${message} on ${DISQUS_BLOCK_CHANGED_CHANNEL}`,
      );
    } catch (error) {
      this.logger.warn(
        `📵 Could not publish Disqus block change ${message}: ${error}`,
      );
    }
  }
}
