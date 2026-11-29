import {
  getAllRedisKeys,
  getRedisKey,
  ICachedUser,
  RedisKey,
  searchRedisKeys,
  User,
} from '@ehog90/spect-entities';
import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { uniq } from 'lodash';
import { createClient, RedisClientType } from 'redis';

import { mapMongoDocumentToCachedUser } from '../../../../utils/mappers';
import { tokenizeKeywords } from '../../../../utils/string-utils';
import { DaoService } from '../../../mongo/services/dao/dao.service';

const fetchMarkerKey = (userId: string) => `user-fetched:${userId}`;
const REBUILD_BATCH_SIZE = 500;
const FLAGBOT_CHANGED_CHANNEL = 'spect:flagbot-changed';
// Sorted set of userId -> lastSeen (epoch ms), used to rank search results by recent activity.
const LAST_SEEN_KEY = 'user-last-seen';
// Keyword indexes of the higher-priority name sources; same layout as RedisKey.KEYWORD ("K.<token>").
const CUSTOM_NAME_KEYWORD_PREFIX = 'CN.';
const OTHER_NAME_KEYWORD_PREFIX = 'ON.';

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

  public async getUsers(userIds: string[]): Promise<[string, ICachedUser][]> {
    if (userIds.length === 0) {
      return [];
    }
    const values = await this.redisClient.mGet(
      userIds.map((userId) => getRedisKey(RedisKey.USER, userId)),
    );
    const users: [string, ICachedUser][] = [];
    userIds.forEach((userId, index) => {
      if (values[index] != null) {
        users.push([userId, JSON.parse(values[index]) as ICachedUser]);
      }
    });
    return users;
  }

  public async rebuildCache(hours = 0) {
    this.logger.log(`Updating cache, hours = ${hours}`);

    const usersQuery =
      hours == 0 ? this.dao.getAllUsers() : this.dao.getLastUpdatedUsers(hours);
    let count = 0;
    let pending: User[] = [];
    const flush = async () => {
      await this.writeUsersToCache(pending);
      count += pending.length;
      pending = [];
      this.logger.debug(`Cache rebuild in progress: ${count} users processed`);
    };
    for await (const user of usersQuery.cursor({
      batchSize: REBUILD_BATCH_SIZE,
    })) {
      pending.push(user);
      if (pending.length === REBUILD_BATCH_SIZE) {
        await flush();
      }
    }
    if (pending.length > 0) {
      await flush();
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

  // Ranking: custom name match, then other names match, then display name / username (keyword) match.
  // Within a tier: more matched keywords first, then most recent activity.
  public async searchForUsers(
    searchString: string,
  ): Promise<{ keys: string[]; userIds: string[] }> {
    const keys = await this.searchForKeys(searchString);
    const tokens = tokenizeKeywords(searchString);
    const [customNameUsers, otherNameUsers] = await Promise.all([
      this.findUsersByKeywordPrefix(CUSTOM_NAME_KEYWORD_PREFIX, tokens),
      this.findUsersByKeywordPrefix(OTHER_NAME_KEYWORD_PREFIX, tokens),
    ]);
    // Commands issued in the same tick are pipelined by node-redis: one round-trip.
    const membersPerKey = await Promise.all(
      keys.map((key) => this.redisClient.sMembers(key)),
    );
    const keysCount = new Map<string, number>();
    for (const usersForKey of membersPerKey) {
      for (const userId of usersForKey) {
        keysCount.set(userId, (keysCount.get(userId) ?? 0) + 1);
      }
    }
    const userIds = [...keysCount.keys()];
    const lastSeen = await this.getLastSeenScores(userIds);
    const tierOf = (userId: string) =>
      customNameUsers.has(userId) ? 1 : otherNameUsers.has(userId) ? 2 : 3;
    const ordered = userIds
      .map((userId, index) => ({
        userId,
        tier: tierOf(userId),
        count: keysCount.get(userId),
        lastSeen: lastSeen[index],
      }))
      .sort(
        (a, b) =>
          a.tier - b.tier || b.count - a.count || b.lastSeen - a.lastSeen,
      );

    return {
      userIds: ordered.map((x) => x.userId),
      keys,
    };
  }

  private async findUsersByKeywordPrefix(
    prefix: string,
    tokens: string[],
  ): Promise<Set<string>> {
    const keyGroups = await Promise.all(
      tokens.map((token) => this.redisClient.keys(`${prefix}${token}*`)),
    );
    const keys = uniq(keyGroups.flat());
    const members = await Promise.all(
      keys.map((key) => this.redisClient.sMembers(key)),
    );
    return new Set(members.flat());
  }

  // Users missing from the index (e.g. before the first full rebuild) score 0, so they rank last among equal matches.
  private async getLastSeenScores(userIds: string[]): Promise<number[]> {
    if (userIds.length === 0) {
      return [];
    }
    const scores = await this.redisClient.zmScore(LAST_SEEN_KEY, userIds);
    return scores.map((score) => score ?? 0);
  }

  public async updateUser(userId: string, user?: User): Promise<string | null> {
    const userData = user ?? (await this.dao.getUserSummary(userId));
    if (!userData) {
      return null;
    }
    await this.writeUsersToCache([userData]);
    return userId;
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

  // A failed publish is logged, not thrown: the change is already stored and the reactor also reloads periodically.
  public async publishFlagbotChange(message: string): Promise<void> {
    if (!this.isReady()) {
      this.logger.warn(`Flagbot change not published (Redis down): ${message}`);
      return;
    }
    try {
      await this.redisClient.publish(FLAGBOT_CHANGED_CHANNEL, message);
    } catch (error) {
      this.logger.warn(`Could not publish flagbot change ${message}: ${error}`);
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
      `${CUSTOM_NAME_KEYWORD_PREFIX}*`,
      `${OTHER_NAME_KEYWORD_PREFIX}*`,
    ];
    for (const keysToRemove of toRemove) {
      const keys = await this.redisClient.keys(keysToRemove);
      for (const key of keys) {
        await this.redisClient.del(key);
      }
    }
    await this.redisClient.del(LAST_SEEN_KEY);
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

  private async writeUsersToCache(users: User[]) {
    const batch = this.redisClient.multi();
    for (const user of users) {
      try {
        this.queueUserData(batch, user);
      } catch (error) {
        this.logger.error(
          `Could not prepare cache entry for user ${user.userId}: ${error}`,
        );
      }
    }
    try {
      await batch.exec();
    } catch (error) {
      this.logger.error(`Redis error: ${error} on ${this.redisUrl}`);
    }
  }

  private queueUserData(
    batch: ReturnType<RedisClientType<any>['multi']>,
    user: User,
  ) {
    const tokensOf = (names: string[]) =>
      uniq(
        names
          .flatMap((name) => tokenizeKeywords(name))
          .filter((kw) => kw.length > 0),
      );
    const customNameTokens = tokensOf(user.cn ? [user.cn] : []);
    const otherNameTokens = tokensOf(user.otherNames ?? []);
    const keywords = tokensOf([
      ...user.kw,
      ...(user.cn ? [user.cn] : []),
      ...(user.otherNames ?? []),
    ]);
    const userData = mapMongoDocumentToCachedUser(user);
    batch.set(
      getRedisKey(RedisKey.USER, user.userId),
      JSON.stringify(userData),
    );
    const lastSeen = user.lastSeen ? new Date(user.lastSeen).getTime() : NaN;
    if (!Number.isNaN(lastSeen)) {
      batch.zAdd(LAST_SEEN_KEY, { score: lastSeen, value: user.userId });
    }
    for (const kw of keywords) {
      const keywordRedisKey = getRedisKey(RedisKey.KEYWORD, kw);
      batch.sAdd(keywordRedisKey, user.userId);
    }
    for (const kw of customNameTokens) {
      batch.sAdd(`${CUSTOM_NAME_KEYWORD_PREFIX}${kw}`, user.userId);
    }
    for (const kw of otherNameTokens) {
      batch.sAdd(`${OTHER_NAME_KEYWORD_PREFIX}${kw}`, user.userId);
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
