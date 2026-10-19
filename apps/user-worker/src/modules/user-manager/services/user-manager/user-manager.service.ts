import { DisqusComment } from '@ehog90/spect-entities';
import { User } from '@ehog90/spect-entities/mongo';
import { Injectable, Logger } from '@nestjs/common';
import { debounceTime, Subject, take } from 'rxjs';

import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

const USER_REFRESH_DEBOUNCE_MS = 60_000;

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
            this.logger.error(`Failed to refresh user ${userId}: ${error}`),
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

  private async checkOutdatedUsers() {
    const outdatedUsers = this.dao.getOutdatedUsers();
    this.logger.log('Checking outdated users...');
    let cnt = 0;
    for await (const user of outdatedUsers.cursor()) {
      const [status, userInfo] = await this.userFetcher.getUserInfo(
        user.userId,
      );
      await this.dao.upsertUser(user.userId, status, userInfo);
      await this.updateUserInRedisCache(user.userId);
      ++cnt;
    }
    this.logger.log(`${cnt} outdated users updated.`);
  }
}
