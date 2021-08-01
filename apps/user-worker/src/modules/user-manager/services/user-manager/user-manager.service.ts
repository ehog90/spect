import { Injectable, Logger } from '@nestjs/common';
import { CommentSubscriberService } from 'src/modules/redis-cache/services/comment-subscriber/comment-subscriber.service';
import { UserFetcherService } from 'src/modules/disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { DisqusComment } from 'src/modules/redis-cache/entities/shared/comment';
import { Cron } from '@nestjs/schedule';
import { bufferTime, map } from 'rxjs/operators';
import { uniq } from 'lodash';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { User } from 'src/modules/mongo/schema/users.schema';

@Injectable()
export class UserManagerService {
  private readonly logger = new Logger(UserManagerService.name);
  constructor(
    private readonly commentSubscriber: CommentSubscriberService,
    private readonly userFetcher: UserFetcherService,
    private readonly redisCacheService: RedisCacheService,
    private readonly dao: DaoService,
  ) {
    this.commentSubscriber.incomingCommentsSubject.subscribe((c) =>
      this.onCommentReceived(c),
    );
    this.commentSubscriber.incomingCommentsSubject
      .pipe(
        map((c) => c.commentBody.author.userId),
        bufferTime(10 * 60 * 1000),
      )
      .subscribe((userIds) => this.updateUsersInRedisCache(uniq(userIds)));
    this.checkOutdatedUsers();
  }

  private async isUserSaved(userId: string) {
    return !!(await this.dao.getUser(userId));
  }

  private async onCommentReceived(comment: DisqusComment) {
    const { userId } = comment.commentBody.author;
    if (!(await this.isUserSaved(userId))) {
      const [status, userInfo] = await this.userFetcher.getUserInfo(userId);
      await this.dao.upsertUser(userId, status, userInfo);
    }
    await this.dao.updateUserStatistics(comment);
  }

  private async updateUsersInRedisCache(userIds: string[]) {
    this.logger.log(`Updating redis cache for ${userIds.length} users...`);
    await Promise.all(userIds.map((id) => this.updateUserInRedisCache(id)));
  }

  private async updateUserInRedisCache(userId) {
    await this.redisCacheService.updateUser(userId);
  }

  @Cron('0 4 * * *')
  private async checkOutdatedUsers() {
    const outdatedUsersCursored = this.dao.getOutdatedUsersCursored();
    this.logger.log('Checking outdated users...');
    let cnt = 0;
    for (
      let user: User = await outdatedUsersCursored.next();
      user != null;
      user = await outdatedUsersCursored.next()
    ) {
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
