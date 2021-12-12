import { User } from '@ehog90/spect-entities/mongo';
import {
  getAllRedisKeys,
  getRedisKey,
  RedisKey,
  searchRedisKeys,
} from '@ehog90/spect-entities/redis';
import { ICachedUser } from '@ehog90/spect-entities/user';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import * as lodash from 'lodash';
import { createClient } from 'redis';
import { mapMongoDocumentToCachedUser } from 'src/utils/mappers';
import { tokenizeKeywords } from 'src/utils/string-utils';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisClientType } from '@node-redis/client/dist/lib/client';

@Injectable()
export class RedisCacheService {
  // #region Properties (2)

  private readonly logger = new Logger(RedisCacheService.name);
  private readonly redisUrl = `redis://${
    process.env.REDIS_HOST ?? 'localhost'
  }`;

  public redisClient: RedisClientType<any>;

  // #endregion Properties (2)

  // #region Constructors (1)

  constructor(private dao: DaoService) {
    this.setupRedis();
  }

  // #endregion Constructors (1)

  // #region Public Methods (7)

  public async getUser(userId: string): Promise<[string, ICachedUser]> {
    const userData = await this.redisClient.get(
      getRedisKey(RedisKey.USER, userId),
    );
    return [userId, JSON.parse(userData) as ICachedUser];
  }

  public async rebuildCache(hours = 0) {
    this.logger.log(`Updating cache, hours = ${hours}`);

    const usersQuery =
      hours == 0 ? this.dao.getAllUsers() : this.dao.getLastUpdatedUsers(hours);
    let count = 0;
    for await (const user of usersQuery.cursor()) {
      await this.processUserData(user);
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
      const keysForToken = await this.redisClient.keys(
        searchRedisKeys(RedisKey.KEYWORD, token),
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
      const usersForKey = await this.redisClient.sMembers(key);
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
    await this.processUserData(userData);
    return userData.userId;
  }

  public async wipeUserAndKeywordsCache() {
    this.logger.log('Wipe Users and Keywords Cache - Started');
    const toRemove = [
      getAllRedisKeys(RedisKey.USER),
      getAllRedisKeys(RedisKey.KEYWORD),
    ];
    for (const keysToRemove of toRemove) {
      const keys = await this.redisClient.keys(keysToRemove);
      for (const key of keys) {
        await this.redisClient.del(key);
      }
    }
    this.logger.log('Wipe Users and Keywords Cache - Finished');
  }

  // #endregion Public Methods (7)

  // #region Private Methods (5)

  private onCommentReceived(commentStr: string) {
    this.logger.log(`Comment received: ${commentStr}`);
  }

  private onRedisConnect() {
    this.logger.log(`Connected to redis: ${this.redisUrl}`);
  }

  private onRedisError(error) {
    this.logger.error(`Redis error: ${error} on ${this.redisUrl}`);
  }

  private async processUserData(user: User) {
    const keywordSource = user.cn ? [...user.kw, user.cn] : user.kw;
    const keywords = keywordSource
      .map((kw) => tokenizeKeywords(kw))
      .reduce((prev, curr) => [...prev, ...curr], [])
      .filter((kw) => kw.length > 0);
    for (const kw of keywords) {
      try {
        const keywordRedisKey = getRedisKey(RedisKey.KEYWORD, kw);
        const userData = mapMongoDocumentToCachedUser(user);
        await this.redisClient.sAdd(keywordRedisKey, user.userId);
        await this.redisClient.set(
          getRedisKey(RedisKey.USER, user.userId),
          JSON.stringify(userData),
        );
      } catch (error) {
        this.logger.error(`Redis error: ${error} on ${this.redisUrl}`);
      }
    }
  }

  private async setupRedis() {
    this.redisClient = createClient({
      url: this.redisUrl,
    });
    this.redisClient.on('error', (err) => this.onRedisError(err));
    this.redisClient.on('connect', () => this.onRedisConnect());
    await this.redisClient.connect();
  }

  // #endregion Private Methods (5)
}
