import {
  DisqusComment,
  DisqusThread,
  extractRedisKey,
  getAllRedisKeys,
  getRedisKey,
  RedisCachedThread,
  RedisKey,
  searchRedisKeys,
} from '@ehog90/spect-entities';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { chunk } from 'lodash';
import { createClient, RedisClientType } from 'redis';

import { days, hours, minutes } from '../../../../utils/time';
import { wait } from '../../../../utils/wait';

const COMMENT_KEY_BATCH_SIZE = 1000;
// Keys scanned per SCAN round-trip (a hint, not a hard limit).
const REDIS_SCAN_COUNT = 1000;
// Keys per MGET round-trip when reading scanned keys.
const REDIS_MGET_BATCH_SIZE = 500;
// Keys per UNLINK round-trip when deleting scanned keys.
const REDIS_UNLINK_BATCH_SIZE = 1000;
// One sorted set for all forums: member is JSON `[forumId, userId]`, score is the last activity time (epoch ms).
const ACTIVE_USERS_KEY = 'AU_ACTIVE_USERS';

const activeUserMember = (forumId: string, userId: string) =>
  JSON.stringify([forumId, userId]);

@Injectable()
export class RedisCacheService implements OnModuleInit, OnModuleDestroy {
  // #region Properties (6)

  private readonly logger = new Logger(RedisCacheService.name);
  private readonly redisUrl = `redis://${
    process.env.REDIS_HOST ?? 'localhost'
  }`;

  public readonly commentExpirationTimeoutSec = days(7, 'S');
  public readonly threadExpirationTimeoutSec = hours(5, 'S');
  public readonly threadInfoExpirationTimeoutSec = hours(48, 'S');
  public readonly voteExpirationTimeoutSec = minutes(1, 'S');

  public redisClient: RedisClientType;

  public async onModuleDestroy() {
    if (this.redisClient?.isOpen) {
      await this.redisClient.quit();
    }
  }

  // #endregion Properties (6)

  // #region Constructors (1)

  public async onModuleInit() {
    await this.setupRedis();
  }

  // #endregion Constructors (1)

  // #region Public Methods (14)

  public async addCommentKeyToCache(commentId: string) {
    await this.redisClient.setEx(
      getRedisKey(RedisKey.COMMENT, commentId),
      this.commentExpirationTimeoutSec,
      'TRUE',
    );
  }

  public async addCommentKeysToCache(commentIds: string[]) {
    if (commentIds.length === 0) {
      return;
    }
    const multi = this.redisClient.multi();
    for (const commentId of commentIds) {
      multi.setEx(
        getRedisKey(RedisKey.COMMENT, commentId),
        this.commentExpirationTimeoutSec,
        'TRUE',
      );
    }
    await multi.exec();
  }

  // Streams comment IDs from the database into the cache in batches.
  public async cacheCommentKeysFrom(
    comments: AsyncIterable<{ comment: { disqusId: string } }>,
  ): Promise<number> {
    let processed = 0;
    let commentIds: string[] = [];
    for await (const { comment } of comments) {
      commentIds.push(comment.disqusId);
      ++processed;
      if (commentIds.length === COMMENT_KEY_BATCH_SIZE) {
        await this.addCommentKeysToCache(commentIds);
        commentIds = [];
      }
    }
    await this.addCommentKeysToCache(commentIds);
    return processed;
  }

  public commentCacheWindowStart(): Date {
    return new Date(Date.now() - this.commentExpirationTimeoutSec * 1000);
  }

  public async getCommentIdsInCache(
    commentIds: string[],
  ): Promise<Set<string>> {
    if (commentIds.length === 0) {
      return new Set();
    }
    const results = await this.redisClient.mGet(
      commentIds.map((commentId) => getRedisKey(RedisKey.COMMENT, commentId)),
    );
    return new Set(commentIds.filter((_, index) => results[index] != null));
  }

  public async addCommentToCache(comment: DisqusComment) {
    await this.addCommentKeyToCache(comment.commentBody.disqusId);
  }

  public async addCommentWithThreadToCache(comment: DisqusComment) {
    await this.addCommentToCache(comment);
    await this.addThreadToCache(comment.threadBody.threadId, comment.forumId);
  }

  public async addThreadToCache(threadId: string, forumId: string) {
    await this.redisClient.setEx(
      getRedisKey(RedisKey.THREAD, threadId),
      this.threadExpirationTimeoutSec,
      forumId,
    );
  }

  public async addThreadInfoToCache(
    threadId: string,
    disqusThread: DisqusThread,
  ) {
    await this.redisClient.setEx(
      getRedisKey(RedisKey.THREAD_INFO, threadId),
      this.threadExpirationTimeoutSec,
      JSON.stringify(disqusThread),
    );
  }

  public async getThreadInfoFromCache(threadId: string): Promise<DisqusThread> {
    const data = await this.redisClient.getEx(
      getRedisKey(RedisKey.THREAD_INFO, threadId),
      {
        EX: this.threadExpirationTimeoutSec,
      },
    );
    return JSON.parse(data);
  }

  public async isThreadInfoInCache(threadId: string): Promise<boolean> {
    const data = await this.redisClient.get(
      getRedisKey(RedisKey.THREAD_INFO, threadId),
    );
    return !!data;
  }

  public async addThreadsToCache(threads: DisqusThread[]) {
    for (const thread of threads) {
      await this.addThreadToCache(thread.id, thread.forum);
    }
  }

  public async addVoteKeyToCache(voteId: string) {
    await this.redisClient.setEx(
      getRedisKey(RedisKey.VOTE, voteId),
      this.voteExpirationTimeoutSec,
      'TRUE',
    );
  }

  public async deleteCachedCommentKeys(): Promise<string[]> {
    const commentKeys = await this.getCachedCommentKeys();
    // UNLINK reclaims memory on a background thread; batched to bound round-trips.
    for (const batch of chunk(commentKeys, REDIS_UNLINK_BATCH_SIZE)) {
      await this.redisClient.unlink(batch);
    }
    return commentKeys;
  }

  public async getActiveThreads(): Promise<RedisCachedThread[]> {
    const keys = await this.scanKeys(getAllRedisKeys(RedisKey.THREAD));
    const threads: RedisCachedThread[] = [];
    for (const batch of chunk(keys, REDIS_MGET_BATCH_SIZE)) {
      const forumIds = await this.redisClient.mGet(batch);
      batch.forEach((key, index) => {
        const forumId = forumIds[index];
        // Dropped if the key expired between SCAN and MGET.
        if (forumId == null) return;
        threads.push({
          forumId,
          threadId: extractRedisKey(RedisKey.THREAD, key),
        });
      });
    }
    return threads;
  }

  public async getCachedCommentKeys(): Promise<string[]> {
    return await this.scanKeys(searchRedisKeys(RedisKey.COMMENT));
  }

  public async isCommentInCache(commentId: string) {
    const result = await this.redisClient.get(
      getRedisKey(RedisKey.COMMENT, commentId),
    );
    return result != null;
  }

  public async isVoteInCache(voteId: string) {
    const result = await this.redisClient.get(
      getRedisKey(RedisKey.VOTE, voteId),
    );
    return result != null;
  }

  // Keeps the latest activity time per user; an older time never overwrites a newer one.
  public async addActiveUser(
    forumId: string,
    userId: string,
    activeAtMs: number,
  ) {
    await this.redisClient.zAdd(
      ACTIVE_USERS_KEY,
      { score: activeAtMs, value: activeUserMember(forumId, userId) },
      { GT: true },
    );
  }

  // Drops users active before `sinceMs` and returns the remaining ones across all forums.
  public async getActiveUsers(
    sinceMs: number,
  ): Promise<{ forumId: string; userId: string; activeAtMs: number }[]> {
    await this.redisClient.zRemRangeByScore(
      ACTIVE_USERS_KEY,
      '-inf',
      `(${sinceMs}`,
    );
    const members = await this.redisClient.zRangeByScoreWithScores(
      ACTIVE_USERS_KEY,
      sinceMs,
      '+inf',
    );
    return members.map(({ value, score }) => {
      const [forumId, userId] = JSON.parse(value) as [string, string];
      return { forumId, userId, activeAtMs: score };
    });
  }

  public isReady(): boolean {
    return this.redisClient?.isReady ?? false;
  }

  // #endregion Public Methods (12)

  // #region Private Methods (4)

  // Non-blocking cursor scan of the keyspace (unlike KEYS, which blocks the server).
  private async scanKeys(match: string): Promise<string[]> {
    const keys: string[] = [];
    for await (const key of this.redisClient.scanIterator({
      MATCH: match,
      COUNT: REDIS_SCAN_COUNT,
    })) {
      keys.push(key);
    }
    return keys;
  }

  private onRedisConnect() {
    this.logger.log(`Connected to redis: ${this.redisUrl}`);
  }

  private onRedisError(error) {
    this.logger.error(`Redis error: ${error} on ${this.redisUrl}`);
  }

  private async setupRedis() {
    this.redisClient = createClient({
      url: this.redisUrl,
      socket: {
        reconnectStrategy: (retries) => Math.min(retries * 100, 3000),
      },
    });
    this.redisClient.on('error', (err) => this.onRedisError(err));
    this.redisClient.on('connect', () => this.onRedisConnect());
    await this.connectWithRetry();
    await this.waitForRedisReady();
  }

  // Redis rejects commands (including the initial connection handshake)
  // with "LOADING" while it is still restoring its dataset on startup.
  private async connectWithRetry(retryDelayMs = 2000): Promise<void> {
    try {
      await this.redisClient.connect();
    } catch (error) {
      this.logger.error(
        `Failed to connect to redis: ${error}. Retrying in ${retryDelayMs}ms`,
      );
      await wait(retryDelayMs);
      await this.connectWithRetry(retryDelayMs);
    }
  }

  // Blocks until redis finishes restoring its dataset (PING keeps failing with "LOADING").
  private async waitForRedisReady(retryDelayMs = 1000): Promise<void> {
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
        await wait(retryDelayMs);
      }
    }
  }

  // #endregion Private Methods (3)
}
