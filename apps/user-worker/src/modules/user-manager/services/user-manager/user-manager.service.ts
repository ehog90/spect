import { DisqusComment } from '@ehog90/spect-entities';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';

import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';

@Injectable()
export class UserManagerService {
  private readonly logger = new Logger(UserManagerService.name);
  constructor(
    private readonly userFetcher: UserFetcherService,
    private readonly redisCacheService: RedisCacheService,
    private readonly dao: DaoService,
  ) {}

  private async isUserSaved(userId: string) {
    return !!(await this.dao.getUser(userId));
  }

  public async handleCommentReceived(comment: DisqusComment) {
    const { userId } = comment.commentBody.author;
    if (!(await this.isUserSaved(userId))) {
      const [status, userInfo] = await this.userFetcher.getUserInfo(userId);
      await this.dao.upsertUser(userId, status, userInfo);
    }
    await this.dao.updateUserStatistics(comment);
    await this.updateUserInRedisCache(comment.commentBody.author.userId);
  }

  private async updateUserInRedisCache(userId) {
    await this.redisCacheService.updateUser(userId);
  }

  @Cron('0 4 * * *')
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
