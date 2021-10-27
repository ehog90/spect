import { DaoService } from '../../../mongo/services/dao/dao.service';
import { createClient, RedisClient } from 'redis';
import * as lodash from 'lodash';
import { tokenizeKeywords } from 'src/utils/string-utils';
import { promisify } from 'util';
import { Cron } from '@nestjs/schedule';
import { mapMongoDocumentToCachedUser } from 'src/utils/mappers';
import { Injectable, Logger } from '@nestjs/common';

import { ICachedUser } from '@ehog90/spect-entities/user';
import {
  getAllRedisKeys,
  getRedisKey,
  RedisKey,
  searchRedisKeys,
} from '@ehog90/spect-entities/redis';
import { User } from '@ehog90/spect-entities/mongo';

@Injectable()
export class RedisCacheService {
  // #region Properties (5)

  private readonly logger = new Logger(RedisCacheService.name);

  public readonly redisClient: RedisClient;

  public getAsync: (string) => Promise<string>;
  public keysAsync: (string) => Promise<string[]>;
  public smembersAsync: (string) => Promise<string[]>;
  public delAsync: (string) => Promise<unknown>;

  // #endregion Properties (5)

  // #region Constructors (1)

  constructor(private dao: DaoService) {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST,
    });
    this.keysAsync = promisify(this.redisClient.keys).bind(this.redisClient);
    this.getAsync = promisify(this.redisClient.get).bind(this.redisClient);
    this.delAsync = promisify(this.redisClient.del).bind(this.redisClient);
    this.smembersAsync = promisify(this.redisClient.smembers).bind(
      this.redisClient,
    );
    this.redisClient.on('error', this.onRedisError.bind(this));
    this.redisClient.on('connect', this.onRedisConnect.bind(this));
  }

  // #endregion Constructors (1)

  // #region Public Methods (6)

  public async getUser(userId: string): Promise<[string, ICachedUser]> {
    const userData = await this.getAsync(getRedisKey(RedisKey.USER, userId));
    return [userId, JSON.parse(userData) as ICachedUser];
  }

  public async rebuildCache(hours = 0) {
    this.logger.log(`Updating cache, hours = ${hours}`);

    const usersQuery =
      hours == 0 ? this.dao.getAllUsers() : this.dao.getLastUpdatedUsers(hours);
    let count = 0;
    for await (const user of usersQuery.cursor()) {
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
        searchRedisKeys(RedisKey.KEYWORD, token),
      );
      keys.push(...keysForToken);
      keyGroups.push(keysForToken);
    }
    return lodash.uniq(keys);
  }

  public async cleanUsersFromCache() {
    this.logger.log('Cleaning redis keys for users.');
    const toRemove = [
      getAllRedisKeys(RedisKey.USER),
      getAllRedisKeys(RedisKey.KEYWORD),
    ];
    for (const keysToRemove of toRemove) {
      const keys = await this.keysAsync(keysToRemove);
      for (const key of keys) {
        await this.delAsync(key);
      }
    }
    this.logger.log('Cleaning redis keys for users completed.');
  }

  public async searchForUsers(
    searchString: string,
  ): Promise<{ keys: string[]; userIds: string[] }> {
    const keys = await this.searchForKeys(searchString);
    const userIds = [];
    const keysCount = {};
    for (const key of keys) {
      const usersForKey = await this.smembersAsync(key);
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

  // #region Private Methods (4)

  private onCommentReceived(commentStr: string) {
    this.logger.log(`Comment received: ${commentStr}`);
  }

  private onRedisConnect() {
    this.logger.log('Connected to redis.');
  }

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
  }

  private processUserData(user: User) {
    const keywords = user.kw
      .map((kw) => tokenizeKeywords(kw))
      .reduce((prev, curr) => [...prev, ...curr], [])
      .filter((kw) => kw.length > 0);
    for (const kw of keywords) {
      try {
        const userData = mapMongoDocumentToCachedUser(user);
        this.redisClient.sadd(getRedisKey(RedisKey.KEYWORD, kw), user.userId);
        this.redisClient.set(
          getRedisKey(RedisKey.USER, user.userId),
          JSON.stringify(userData),
        );
      } catch (e) {
        this.logger.log('Redis error: ' + e);
      }
    }
  }

  // #endregion Private Methods (4)
}
