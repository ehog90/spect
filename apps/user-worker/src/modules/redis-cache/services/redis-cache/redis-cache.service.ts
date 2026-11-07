import { User } from '@ehog90/spect-entities/mongo';
import {
  getAllRedisKeys,
  getRedisKey,
  RedisKey,
  searchRedisKeys,
} from '@ehog90/spect-entities/redis';
import { ICachedUser } from '@ehog90/spect-entities/user';
import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { orderBy, toPairs, uniq } from 'lodash';
import { createClient, RedisClientType } from 'redis';

import { mapMongoDocumentToCachedUser } from '../../../../utils/mappers';
import { tokenizeKeywords } from '../../../../utils/string-utils';
import { DaoService } from '../../../mongo/services/dao/dao.service';

const fetchMarkerKey = (userId: string) => `user-fetched:${userId}`;

@Injectable()
export class RedisCacheService implements OnModuleInit, OnApplicationShutdown {
  // #region Properties (3)

  private readonly logger = new Logger(RedisCacheService.name);
  private readonly redisUrl = `redis://${
    process.env.REDIS_HOST ?? 'localhost'
  }`;

  public redisClient: RedisClientType<any>;

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(private dao: DaoService) {}

  public async onModuleInit(): Promise<void> {
    await this.setupRedis();
  }

  // #endregion Constructors (1)

  // #region Public Methods (6)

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
      if (count % 100 === 0) {
        this.logger.debug(
          `Cache rebuild in progress: ${count} users processed`,
        );
      }
    }
    this.logger.log(
      `Cache updated, user count, users: ${count}, hours: ${hours}`,
    );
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
    return uniq(keys);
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
    const pairs = toPairs(keysCount);
    const orderedPairs = orderBy(pairs, ['1'], ['desc']);

    return {
      userIds: orderedPairs.map((x) => x[0]),
      keys,
    };
  }

  public async updateUser(userId: string, user?: User): Promise<string | null> {
    const userData = user ?? (await this.dao.getUserSummary(userId));
    if (!userData) {
      return null;
    }
    await this.processUserData(userData);
    return userId;
  }

  public async tryAcquireLock(key: string, ttlMs: number): Promise<boolean> {
    const result = await this.redisClient.set(key, '1', {
      NX: true,
      PX: ttlMs,
    });
    return result === 'OK';
  }

  public async releaseLock(key: string): Promise<void> {
    await this.redisClient.del(key);
  }

  // A Redis failure reads as "no marker" so callers fall back to the database.
  public async hasRecentFetch(userId: string): Promise<boolean> {
    if (!this.isReady()) {
      return false;
    }
    try {
      return (await this.redisClient.exists(fetchMarkerKey(userId))) === 1;
    } catch (error) {
      this.logger.warn(`Could not read fetch marker of ${userId}: ${error}`);
      return false;
    }
  }

  public async markFetched(userId: string, ttlMs: number): Promise<void> {
    if (!this.isReady() || ttlMs < 1) {
      return;
    }
    try {
      await this.redisClient.set(fetchMarkerKey(userId), '1', {
        PX: Math.ceil(ttlMs),
      });
    } catch (error) {
      this.logger.warn(`Could not write fetch marker of ${userId}: ${error}`);
    }
  }

  public isReady(): boolean {
    return this.redisClient?.isReady ?? false;
  }

  public async onApplicationShutdown(): Promise<void> {
    if (this.redisClient?.isOpen) {
      await this.redisClient.quit();
    }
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

  // #endregion Public Methods (6)

  // #region Private Methods (4)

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
    try {
      const userData = mapMongoDocumentToCachedUser(user);
      const batch = this.redisClient.multi();
      batch.set(
        getRedisKey(RedisKey.USER, user.userId),
        JSON.stringify(userData),
      );
      for (const kw of uniq(keywords)) {
        const keywordRedisKey = getRedisKey(RedisKey.KEYWORD, kw);
        batch.sAdd(keywordRedisKey, user.userId);
      }
      await batch.exec();
    } catch (error) {
      this.logger.error(`Redis error: ${error} on ${this.redisUrl}`);
    }
  }

  private async setupRedis() {
    this.redisClient = createClient({
      url: this.redisUrl,
    });
    this.redisClient.on('error', (err) => this.onRedisError(err));
    this.redisClient.on('connect', () => this.onRedisConnect());
    await this.redisClient.connect();
    await this.waitForRedisReady();
  }

  private async waitForRedisReady(): Promise<void> {
    while (true) {
      try {
        await this.redisClient.ping();
        return;
      } catch (error) {
        if (!String(error).includes('LOADING')) {
          throw error;
        }

        this.logger.warn(
          'Redis is loading its dataset; waiting to become ready',
        );
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  // #endregion Private Methods (4)
}
