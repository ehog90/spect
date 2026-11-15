import { DisqusComment, User } from '@ehog90/spect-entities';
import { Injectable, Logger } from '@nestjs/common';
import { nanoid } from 'nanoid';
import { debounceTime, Subject, take } from 'rxjs';

import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { BackfillProgressDataService } from '../../../mongo/services/backfill-progress-data/backfill-progress-data.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { OutdatedUsersSnapshotDataService } from '../../../mongo/services/outdated-users-snapshot-data/outdated-users-snapshot-data.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import {
  BackfillProgressPublisherService,
  OutdatedUsersBackfillProgressMessage,
} from '../backfill-progress-publisher/backfill-progress-publisher.service';

const USER_REFRESH_DEBOUNCE_MS = 60_000;
const USER_FETCH_INTERVAL_MS = 24 * 60 * 60 * 1000;
const OUTDATED_USERS_CONCURRENCY = 10;
const OUTDATED_USERS_PROGRESS_EVERY = 100;

@Injectable()
export class UserManagerService {
  private readonly logger = new Logger(UserManagerService.name);
  // Each comment restarts its user's quiet-period timer; the entry is removed when the refresh fires.
  private readonly pendingRefreshes = new Map<string, Subject<void>>();
  private activeOutdatedUsersRun?: {
    abort: AbortController;
    finished: Promise<void>;
  };

  constructor(
    private readonly userFetcher: UserFetcherService,
    private readonly redisCacheService: RedisCacheService,
    private readonly dao: DaoService,
    private readonly progressPublisher: BackfillProgressPublisherService,
    private readonly backfillProgressDataService: BackfillProgressDataService,
    private readonly outdatedUsersSnapshotDataService: OutdatedUsersSnapshotDataService,
  ) {}

  public async handleCommentReceived(comment: DisqusComment) {
    const userId = comment.commentBody.author.userId;
    await this.dao.updateUserStatistics(comment);
    this.scheduleUserRefresh(userId);
  }

  private scheduleUserRefresh(userId: string) {
    let pending = this.pendingRefreshes.get(userId);
    if (!pending) {
      pending = new Subject<void>();
      this.pendingRefreshes.set(userId, pending);
      pending
        .pipe(debounceTime(USER_REFRESH_DEBOUNCE_MS), take(1))
        .subscribe(() => {
          this.pendingRefreshes.delete(userId);
          this.refreshUser(userId).catch((error) =>
            this.logger.error(`❌ Failed to refresh user ${userId}: ${error}`),
          );
        });
    }
    pending.next();
  }

  // The Redis marker avoids Disqus calls across replicas; without it (miss or Redis down) the saved `updated` date decides.
  private async refreshUser(userId: string) {
    if (await this.redisCacheService.hasRecentFetch(userId)) {
      await this.updateUserInRedisCache(userId);
      return;
    }
    const savedUser = await this.dao.getUserSummary(userId);
    // Stubs created by updateUserStatistics have updated = Date(0), so they age past the threshold and are fetched.
    // Users with no `updated` at all (legacy documents) are also fetched.
    const ageMs = savedUser?.updated
      ? Date.now() - new Date(savedUser.updated).getTime()
      : Infinity;
    if (ageMs >= USER_FETCH_INTERVAL_MS) {
      await this.fetchAndStoreUser(userId);
      return;
    }
    await this.redisCacheService.markFetched(
      userId,
      USER_FETCH_INTERVAL_MS - Math.max(ageMs, 0),
    );
    await this.updateUserInRedisCache(userId, savedUser);
  }

  public async updateOneUser(userId: string) {
    await this.fetchAndStoreUser(userId);
  }

  // The marker is written only after a successful save, so a failed fetch is retried on the next comment.
  private async fetchAndStoreUser(userId: string) {
    const [status, userInfo] = await this.userFetcher.getUserInfo(userId);
    await this.dao.upsertUser(userId, status, userInfo);
    await this.redisCacheService.markFetched(userId, USER_FETCH_INTERVAL_MS);
    await this.updateUserInRedisCache(userId);
  }

  private async updateUserInRedisCache(userId: string, user?: User) {
    await this.redisCacheService.updateUser(userId, user);
  }

  // Runs in the background so the HTTP trigger returns without waiting for every Disqus fetch.
  // A new check cancels the running one. The new run waits for the old one to stop, so their progress messages never interleave.
  public startOutdatedUsersCheck(hours: number): void {
    const previous = this.activeOutdatedUsersRun;
    if (previous) {
      this.logger.warn(
        '🛑 New outdated users check received, cancelling the running one.',
      );
      previous.abort.abort();
    }
    const abort = new AbortController();
    const finished = (async () => {
      await previous?.finished;
      this.logger.log(`🚀 Starting outdated users check (hours=${hours})`);
      await this.runOutdatedUsersCheck(hours, abort.signal);
    })();
    const run = { abort, finished };
    this.activeOutdatedUsersRun = run;
    void finished.then(() => {
      if (this.activeOutdatedUsersRun === run) {
        this.activeOutdatedUsersRun = undefined;
      }
    });
  }

  private async runOutdatedUsersCheck(hours: number, signal: AbortSignal) {
    try {
      this.logger.log(
        `⏱️ Running outdated users check with ${hours}h threshold`,
      );
      await this.checkOutdatedUsers(hours, signal);
    } catch (error) {
      this.logger.error(
        `❌ Outdated users check failed (hours=${hours}): ${error}`,
      );
    }
  }

  public async checkOutdatedUsers(hours: number, signal?: AbortSignal) {
    const jobId = nanoid();
    const startedAt = new Date().toISOString();
    let snapshotId: string | undefined;
    this.logger.log(
      `📊 Backfill started: jobId=${jobId}, hours=${hours}, startedAt=${startedAt}`,
    );
    try {
      await this.backfillProgressDataService.createJob(jobId, hours);
      await this.progressPublisher.publish({
        startedAt,
        status: 'counting',
        total: null,
        processed: 0,
        updated: 0,
        failed: 0,
      });
      const total = await this.dao.countOutdatedUsers(hours);
      if (signal?.aborted) {
        this.logger.warn(
          '🛑 Outdated users check cancelled before backfilling.',
        );
        await this.backfillProgressDataService.markCancelled(jobId);
        return;
      }
      this.logger.log(
        `🔄 Backfilling ${total} users not updated in the last ${hours} hour(s)...`,
      );
      await this.backfillProgressDataService.updateProgress(jobId, {
        status: 'started',
        total,
      });
      await this.progressPublisher.publish({
        startedAt,
        status: 'started',
        total,
        processed: 0,
        updated: 0,
        failed: 0,
      });
      const outdatedUsers =
        total > 0 ? await this.dao.getOutdatedUsers(hours) : [];
      // The snapshot keeps the exact user list of this run, so it can be resumed after a restart.
      snapshotId = nanoid();
      await this.outdatedUsersSnapshotDataService.createSnapshot(
        snapshotId,
        jobId,
        outdatedUsers.map((user) => user.userId),
        hours,
      );
      await this.outdatedUsersSnapshotDataService.updateProcessingStatus(
        snapshotId,
        0,
        'in_progress',
      );
      let updated = 0;
      let failed = 0;
      // Chained so progress messages reach Kafka one at a time, in the order the users finished.
      let progressQueue: Promise<void> = Promise.resolve();
      const reportProgress = () => {
        if (signal?.aborted) {
          return;
        }
        const processed = updated + failed;
        const progress: OutdatedUsersBackfillProgressMessage = {
          startedAt,
          status: 'in_progress',
          total,
          processed,
          updated,
          failed,
        };
        const persistProgress = processed % OUTDATED_USERS_PROGRESS_EVERY === 0;
        progressQueue = progressQueue.then(async () => {
          await this.progressPublisher.publish(progress);
          if (persistProgress) {
            await this.backfillProgressDataService.updateProgress(jobId, {
              status: 'in_progress',
              processed,
              updated,
              failed,
            });
            await this.outdatedUsersSnapshotDataService.updateProcessingStatus(
              snapshotId,
              processed,
            );
          }
        });
        if (persistProgress) {
          this.logger.log(
            `📊 Outdated users progress: ${processed}/${total} processed (${updated} updated, ${failed} skipped)`,
          );
        }
      };
      await this.runWithConcurrency(
        outdatedUsers,
        OUTDATED_USERS_CONCURRENCY,
        async (user) => {
          try {
            await this.fetchAndStoreUser(user.userId);
            ++updated;
          } catch (error) {
            // Left untouched so the user stays outdated and is retried on the next run.
            ++failed;
            this.logger.warn(
              `⚠️ Skipped outdated user ${user.userId}: ${error}`,
            );
          }
          reportProgress();
        },
        signal,
      );
      await progressQueue;
      if (signal?.aborted) {
        this.logger.warn(
          `🛑 Outdated users check cancelled after ${updated + failed}/${total} processed.`,
        );
        await this.recordCancellation(jobId, snapshotId);
        return;
      }
      this.logger.log(
        `✅ Backfill completed: ${updated} updated, ${failed} skipped, ${updated + failed}/${total} processed (startedAt=${startedAt})`,
      );
      await this.backfillProgressDataService.markCompleted(jobId, {
        processed: updated + failed,
        updated,
        failed,
      });
      await this.outdatedUsersSnapshotDataService.markCompleted(snapshotId);
      await this.progressPublisher.publish({
        startedAt,
        status: 'completed',
        total,
        processed: updated + failed,
        updated,
        failed,
        finalCompleted: 100,
      });
    } catch (error) {
      await this.recordFailure(jobId, snapshotId, error);
      throw error;
    }
  }

  // Snapshots have no cancelled status, so a cancelled run's snapshot is marked failed with the reason.
  private async recordCancellation(jobId: string, snapshotId?: string) {
    await this.backfillProgressDataService.markCancelled(jobId);
    if (snapshotId) {
      await this.outdatedUsersSnapshotDataService.markFailed(
        snapshotId,
        'Cancelled by a newer outdated users check',
      );
    }
  }

  // Logs tracking errors instead of throwing them, so the original backfill error is the one that propagates.
  private async recordFailure(
    jobId: string,
    snapshotId: string | undefined,
    error: unknown,
  ) {
    const message = String(error);
    await this.backfillProgressDataService
      .markFailed(jobId, message)
      .catch((trackingError) =>
        this.logger.error(
          `❌ Could not record failure for job ${jobId}: ${trackingError}`,
        ),
      );
    if (snapshotId) {
      await this.outdatedUsersSnapshotDataService
        .markFailed(snapshotId, message)
        .catch((trackingError) =>
          this.logger.error(
            `❌ Could not record failure for snapshot ${snapshotId}: ${trackingError}`,
          ),
        );
    }
  }

  private async runWithConcurrency<T>(
    items: T[],
    concurrency: number,
    task: (item: T) => Promise<void>,
    signal?: AbortSignal,
  ): Promise<void> {
    let nextIndex = 0;
    const worker = async () => {
      while (nextIndex < items.length) {
        if (signal?.aborted) {
          return;
        }
        const item = items[nextIndex++];
        await task(item);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(concurrency, items.length) }, worker),
    );
  }
}
