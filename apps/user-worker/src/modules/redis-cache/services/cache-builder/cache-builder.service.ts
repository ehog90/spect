import { DaoService } from '../../../mongo/services/dao/dao.service';
import { UserDataDocument } from '../../../mongo/scheme/user-data.schema';
import { Injectable, Logger } from '@nestjs/common';
import { createClient, RedisClient } from 'redis';
import * as lodash from 'lodash';
import { tokenizeKeywords } from 'src/utils/string-utils';
import { promisify } from 'util';
import { Cron } from '@nestjs/schedule';
import { IUserIdAndNames } from 'src/entities';

@Injectable()
export class CacheBuilderService {
  private readonly logger = new Logger(CacheBuilderService.name);
  public readonly redisClient: RedisClient;
  public keysAsync: (string) => Promise<string[]>;
  public smembersAsync: (string) => Promise<string[]>;
  public getAsync: (string) => Promise<string>;
  public readonly globalPrefix = 'sp_';
  public readonly keywordPrefix = 'k_';
  public readonly userPrefix = 'u_';

  constructor(private dao: DaoService) {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST,
      prefix: this.globalPrefix,
      db: 421,
    });
    this.keysAsync = promisify(this.redisClient.keys).bind(this.redisClient);
    this.getAsync = promisify(this.redisClient.get).bind(this.redisClient);
    this.smembersAsync = promisify(this.redisClient.smembers).bind(
      this.redisClient,
    );
    this.redisClient.on('error', this.onRedisError.bind(this));
  }

  @Cron('0 */4 * * *')
  public async rebuildCacheRegular() {
    this.rebuildCache(4);
  }

  public async rebuildCache(hours = 0) {
    this.logger.log(`Updating cache, hours = ${hours}`);
    const usersCursor =
      hours == 0
        ? this.dao.getAllUsersCursored()
        : this.dao.getLastUpdatedUsersCursored(hours);
    let count = 0;
    for (
      let user = await usersCursor.next();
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

  public async updateUser(userId: string): Promise<IUserIdAndNames> {
    const userData = await this.dao.getUser(userId);
    this.processUserData(userData);
    return { names: userData.names, userId: userData.userId };
  }

  private processUserData(user: UserDataDocument) {
    const keywords = user.kw
      .map((kw) => tokenizeKeywords(kw))
      .reduce((prev, curr) => [...prev, ...curr], [])
      .filter((kw) => kw.length > 0);
    for (const kw of keywords) {
      try {
        const userData = {
          n: user.names,
          b: user.bm,
          a: user.about,
          cn: user.cn,
          li: user.li,
          ls: user.lastSeen,
          jd: user.joinDate,
        };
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

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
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

  public async getUser(userId: string): Promise<any> {
    const userData = await this.getAsync(`${this.userPrefix}${userId}`);
    return JSON.parse(userData);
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
}
