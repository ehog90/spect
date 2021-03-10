import { DaoService } from '../../../mongo/services/dao/dao.service';
import { createClient, RedisClient } from 'redis';
import * as lodash from 'lodash';
import { tokenizeKeywords } from 'src/utils/string-utils';
import { promisify } from 'util';
import { Cron } from '@nestjs/schedule';
import { mapMongoDocumentToCachedUser } from 'src/utils/mappers';
import { CACHE_MANAGER, Inject, Injectable, Logger } from '@nestjs/common';
import { ICachedUser } from 'src/entities';
import { User } from 'src/modules/mongo/entities/users';
import { DisqusComment } from '../../entities/shared/comment';

@Injectable()
export class RedisCacheService {
  // #region Properties (8)

  private readonly logger = new Logger(RedisCacheService.name);

  public readonly globalPrefix = 'sp_';
  public readonly keywordPrefix = 'k_';
  public readonly redisClient: RedisClient;
  public readonly userPrefix = 'u_';
  public readonly bulkCommentsRedisSubject = 'BULK_COMMENTS';
  public readonly commentsRedisSubject = 'COMMENTS';
  public readonly votesRedisSubject = 'VOTES';

  public getAsync: (string) => Promise<string>;
  public keysAsync: (string) => Promise<string[]>;
  public smembersAsync: (string) => Promise<string[]>;

  // #endregion Properties (8)

  // #region Constructors (1)

  constructor(
    private dao: DaoService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST,
      prefix: this.globalPrefix,
    });
    this.keysAsync = promisify(this.redisClient.keys).bind(this.redisClient);
    this.getAsync = promisify(this.redisClient.get).bind(this.redisClient);
    this.smembersAsync = promisify(this.redisClient.smembers).bind(
      this.redisClient,
    );
    this.redisClient.on('error', this.onRedisError.bind(this));
    this.redisClient.on('message', (channel, message) =>
      this.onMessageReceived(channel, message),
    );
    this.redisClient.subscribe(this.commentsRedisSubject);
  }

  // #endregion Constructors (1)

  // #region Public Methods (6)

  public async getUser(userId: string): Promise<[string, ICachedUser]> {
    const userData = await this.getAsync(`${this.userPrefix}${userId}`);
    return [userId, JSON.parse(userData) as ICachedUser];
  }

  public async rebuildCache(hours = 0) {
    this.logger.log(`Updating cache, hours = ${hours}`);
    const usersCursor =
      hours == 0
        ? this.dao.getAllUsersCursored()
        : this.dao.getLastUpdatedUsersCursored(hours);
    let count = 0;
    for (
      let user: User = await usersCursor.next();
      user != null;
      user = await usersCursor.next()
    ) {
      this.processUserData(user);
      ++count;
    }
    this.logger.log(
      `Cache updated, user count, users: ${count}, hours: ${hours}`,
    );
  }

  @Cron('0 */4 * * *')
  public async rebuildCacheRegular() {
    this.rebuildCache(4);
  }

  public async searchForKeys(searchString: string): Promise<string[]> {
    const tokens = tokenizeKeywords(searchString);
    const keys = [];
    const keyGroups: string[][] = [];
    for (const token of tokens) {
      const keysForToken = await this.keysAsync(
        `${this.globalPrefix}${this.keywordPrefix}${token}*`,
      );
      keys.push(...keysForToken);
      keyGroups.push(keysForToken);
    }
    return lodash.uniq(keys);
  }

  public async searchForUsers(
    searchString: string,
  ): Promise<{ keys: string[]; userIds: string[] }> {
    const keys = await this.searchForKeys(searchString);
    const userIds = [];
    const keysCount = {};
    for (const key of keys) {
      const correctKey = key.substr(this.globalPrefix.length);
      const usersForKey = await this.smembersAsync(correctKey);
      userIds.push(...usersForKey);
      for (const userKey of usersForKey) {
        if (keysCount[userKey]) {
          keysCount[userKey] = keysCount[userKey] + 1;
        } else {
          keysCount[userKey] = 1;
        }
      }
    }
    const pairs = lodash.toPairs(keysCount);
    const orderedPairs = lodash.orderBy(pairs, ['1'], ['desc']);

    return {
      userIds: orderedPairs.map((x) => x[0]),
      keys,
    };
  }

  public async updateUser(userId: string): Promise<string> {
    const userData = await this.dao.getUser(userId);
    this.processUserData(userData);
    return userData.userId;
  }

  // #endregion Public Methods (6)

  // #region Private Methods (2)

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
  }

  private processUserData(user: User) {
    const keywords = user.keywords
      .map((kw) => tokenizeKeywords(kw))
      .reduce((prev, curr) => [...prev, ...curr], [])
      .filter((kw) => kw.length > 0);
    for (const kw of keywords) {
      try {
        const userData = mapMongoDocumentToCachedUser(user);
        this.redisClient.sadd(`${this.keywordPrefix}${kw}`, user.userId);
        this.redisClient.set(
          `${this.userPrefix}${user.userId}`,
          JSON.stringify(userData),
        );
      } catch (e) {
        this.logger.log('Redis error: ' + e);
      }
    }
  }

  private onMessageReceived(channel: string, message: string) {
    if (channel === this.commentsRedisSubject) {
      this.onCommentReceived(JSON.parse(message) as DisqusComment);
    }
  }

  private onCommentReceived(comment: DisqusComment) {
    this.logger.log(
      `Comment received: ${comment.commentBody.disqusId} ${comment.commentBody.author.displayName}`,
    );
  }

  // #endregion Private Methods (2)
}
