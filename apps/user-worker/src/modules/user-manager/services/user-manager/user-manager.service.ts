import { DisqusComment } from '@ehog90/spect-entities';
import { User } from '@ehog90/spect-entities/mongo';
import { Injectable, Logger } from '@nestjs/common';
import { debounceTime, Subject, take } from 'rxjs';

import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

const USER_REFRESH_DEBOUNCE_MS = 60_000;
const OUTDATED_USERS_LOCK_KEY = 'lock:user-manager:outdated-users';
// Only matters if the owning replica dies mid-run; a normal run releases the lock in finally.
const OUTDATED_USERS_LOCK_TTL_MS = 6 * 60 * 60 * 1000;

@Injectable()
export class UserManagerService {
  private readonly logger = new Logger(UserManagerService.name);
  // Each comment restarts its user's quiet-period timer; the entry is removed when the refresh fires.
  private readonly pendingRefreshes = new Map<string, Subject<void>>();

  constructor(
    private readonly userFetcher: UserFetcherService,
    private readonly redisCacheService: RedisCacheService,
    private readonly dao: DaoService,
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

  // A single read serves both the existence check and the cache update.
  private async refreshUser(userId: string) {
    const savedUser = await this.dao.getUserSummary(userId);
    // updateUserStatistics upserts stub documents without a status, so a missing status means the user still needs fetching from Disqus.
    if (savedUser?.status) {
      await this.updateUserInRedisCache(userId, savedUser);
      return;
    }
    const [status, userInfo] = await this.userFetcher.getUserInfo(userId);
    await this.dao.upsertUser(userId, status, userInfo);
    await this.updateUserInRedisCache(userId);
  }

  private async updateUserInRedisCache(userId: string, user?: User) {
    await this.redisCacheService.updateUser(userId, user);
  }

  // Runs in the background so the HTTP trigger returns without waiting for every Disqus fetch.
  public async startOutdatedUsersCheck(hours: number): Promise<boolean> {
    const acquired = await this.redisCacheService.tryAcquireLock(
      OUTDATED_USERS_LOCK_KEY,
      OUTDATED_USERS_LOCK_TTL_MS,
    );
    if (!acquired) {
      return false;
    }
    void this.runOutdatedUsersCheck(hours);
    return true;
  }

  private async runOutdatedUsersCheck(hours: number) {
    try {
      await this.checkOutdatedUsers(hours);
    } catch (error) {
      this.logger.error(`❌ Outdated users check failed: ${error}`);
    } finally {
      await this.redisCacheService
        .releaseLock(OUTDATED_USERS_LOCK_KEY)
        .catch((error) =>
          this.logger.error(
            `❌ Failed to release outdated users lock: ${error}`,
          ),
        );
    }
  }

  public async checkOutdatedUsers(hours: number) {
    const outdatedUsers = this.dao.getOutdatedUsers(hours);
    this.logger.log(
      `🔄 Checking users not updated in the last ${hours} hour(s)...`,
    );
    let cnt = 0;
    let failed = 0;
    for await (const user of outdatedUsers.cursor()) {
      try {
        const [status, userInfo] = await this.userFetcher.getUserInfo(
          user.userId,
        );
        await this.dao.upsertUser(user.userId, status, userInfo);
        await this.updateUserInRedisCache(user.userId);
        ++cnt;
      } catch (error) {
        // Left untouched so the user stays outdated and is retried on the next run.
        ++failed;
        this.logger.warn(`⚠️ Skipped outdated user ${user.userId}: ${error}`);
      }
    }
    this.logger.log(`✅ ${cnt} outdated users updated, ${failed} skipped.`);
  }
}
