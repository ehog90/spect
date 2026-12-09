import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { Interval } from '@nestjs/schedule';
import { hostname } from 'node:os';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { DisqusBlockExpiryStoreService } from '../../../redis-cache/services/disqus-block-expiry-store/disqus-block-expiry-store.service';
import { ExpireUserDisqusBlockCommand } from '../../commands/expire-user-disqus-block.command';

const POLL_INTERVAL_MS = 10_000;
const CLAIM_BATCH_SIZE = 100;
const RETRY_DELAY_MS = 60_000;
const RECONCILE_INTERVAL_MS = 60 * 60 * 1000;
// Slightly shorter than the interval, so the next hourly run of some replica can take the lock again.
const RECONCILE_LOCK_TTL_MS = RECONCILE_INTERVAL_MS - 60_000;

/**
 * Runs on every replica. Expiries live in a Redis sorted set; each poll claims the due user ids with an
 * atomic script, so every expiry is handed to exactly one replica. The unblock itself is a conditional
 * MongoDB update, so even a duplicate delivery (e.g. after a reconcile) can't unblock twice.
 */
@Injectable()
export class DisqusBlockExpiryWatcherService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DisqusBlockExpiryWatcherService.name);
  private readonly replicaId = `${hostname()}:${process.pid}`;
  private polling = false;

  constructor(
    private readonly expiryStore: DisqusBlockExpiryStoreService,
    private readonly dao: UserModerationDaoService,
    private readonly commandBus: CommandBus,
  ) {}

  public async onApplicationBootstrap(): Promise<void> {
    this.logger.log(
      `👀 Disqus block expiry watcher started on replica ${this.replicaId}`,
    );
    await this.reconcile();
  }

  @Interval(POLL_INTERVAL_MS)
  public async poll(): Promise<void> {
    if (this.polling || !this.expiryStore.isReady()) {
      return;
    }
    this.polling = true;
    try {
      let claimed: string[];
      do {
        claimed = await this.expiryStore.claimDue(new Date(), CLAIM_BATCH_SIZE);
        if (claimed.length > 0) {
          this.logger.log(
            `🏆 Replica ${this.replicaId} claimed ${claimed.length} expired Disqus block(s): ${claimed.join(', ')}`,
          );
        }
        for (const userId of claimed) {
          await this.expire(userId);
        }
      } while (claimed.length === CLAIM_BATCH_SIZE);
    } catch (error) {
      this.logger.error(`💥 Disqus block expiry poll failed: ${error}`);
    } finally {
      this.polling = false;
    }
  }

  // Re-seeds the Redis schedule from MongoDB, covering expiries lost to a Redis failure or a crash right
  // after a claim. Existing entries are kept. One replica per period does this, guarded by a Redis lock.
  @Interval(RECONCILE_INTERVAL_MS)
  public async reconcile(): Promise<void> {
    if (!this.expiryStore.isReady()) {
      this.logger.warn('📵 Disqus block reconcile skipped: Redis not ready');
      return;
    }
    try {
      const acquired = await this.expiryStore.tryAcquireReconcileLock(
        this.replicaId,
        RECONCILE_LOCK_TTL_MS,
      );
      if (!acquired) {
        this.logger.debug('🔒 Disqus block reconcile runs on another replica');
        return;
      }
      const blocks = await this.dao.findExpiringDisqusBlocks();
      const added = await this.expiryStore.scheduleMissing(
        blocks.map(({ userId, disqusBlocked }) => ({
          userId,
          until: new Date(disqusBlocked.until),
        })),
      );
      this.logger.log(
        `🌱 Disqus block reconcile done: ${blocks.length} expiring block(s) in MongoDB, ${added} missing expiry(ies) re-scheduled`,
      );
    } catch (error) {
      this.logger.error(`💥 Disqus block reconcile failed: ${error}`);
    }
  }

  // On failure the expiry goes back into the schedule, so it's retried instead of lost.
  private async expire(userId: string): Promise<void> {
    try {
      await this.commandBus.execute(new ExpireUserDisqusBlockCommand(userId));
    } catch (error) {
      const retryAt = new Date(Date.now() + RETRY_DELAY_MS);
      this.logger.error(
        `💥 Could not expire the Disqus block of ${userId}, retrying at ${retryAt.toISOString()} 🔁: ${error}`,
      );
      try {
        await this.expiryStore.schedule(userId, retryAt);
      } catch (scheduleError) {
        this.logger.error(
          `🆘 Could not re-schedule ${userId}, the reconcile will pick it up: ${scheduleError}`,
        );
      }
    }
  }
}
