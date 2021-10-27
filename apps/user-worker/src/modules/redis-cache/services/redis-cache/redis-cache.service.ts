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
import { createClient, RedisClient } from 'redis';
import { mapMongoDocumentToCachedUser } from 'src/utils/mappers';
import { tokenizeKeywords } from 'src/utils/string-utils';
import { promisify } from 'util';
import { DaoService } from '../../../mongo/services/dao/dao.service';

@Injectable()
export class RedisCacheService {
  // #region Properties (8)

  private readonly logger = new Logger(RedisCacheService.name);

  public readonly redisClient: RedisClient;

  public delAsync: (string) => Promise<unknown>;
  public getAsync: (string) => Promise<string>;
  public keysAsync: (string) => Promise<string[]>;
  public saddAsync: (k, v) => Promise<unknown>;
  public setAsync: (k, v) => Promise<unknown>;
  public smembersAsync: (string) => Promise<string[]>;

  // #endregion Properties (8)

  // #region Constructors (1)

  constructor(private dao: DaoService) {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST,
    });
    this.keysAsync = promisify(this.redisClient.keys).bind(this.redisClient);
    this.getAsync = promisify(this.redisClient.get).bind(this.redisClient);
    this.delAsync = promisify(this.redisClient.del).bind(this.redisClient);
    this.saddAsync = promisify(this.redisClient.sadd).bind(this.redisClient);
    this.setAsync = promisify(this.redisClient.set).bind(this.redisClient);
    this.smembersAsync = promisify(this.redisClient.smembers).bind(
      this.redisClient,
    );
    this.redisClient.on('error', this.onRedisError.bind(this));
    this.redisClient.on('connect', this.onRedisConnect.bind(this));
  }

  // #endregion Constructors (1)

  // #region Public Methods (7)

  public async wipeUserAndKeywordsCache() {
    this.logger.log('Wipe Users and Keywords Cache - Started');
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
    this.logger.log('Wipe Users and Keywords Cache - Finished');
  }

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
      const keysForToken = await this.keysAsync(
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
    await this.processUserData(userData);
    return userData.userId;
  }

  // #endregion Public Methods (7)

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
        await this.saddAsync(keywordRedisKey, user.userId);
        await this.setAsync(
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
