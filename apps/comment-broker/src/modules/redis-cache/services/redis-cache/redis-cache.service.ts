import {
  DisqusComment,
  DisqusThread,
  DisqusVote,
} from '@ehog90/spect-entities/disqus';
import {
  extractRedisKey,
  getAllRedisKeys,
  getRedisKey,
  RedisCachedThread,
  RedisKey,
  RedisTopic,
  searchRedisKeys,
} from '@ehog90/spect-entities/redis';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { createClient, RedisClientType } from 'redis';

import { hours, minutes } from '../../../../utils/time';
import { wait } from '../../../../utils/wait';

@Injectable()
export class RedisCacheService implements OnModuleInit, OnModuleDestroy {
  // #region Properties (6)

  private readonly logger = new Logger(RedisCacheService.name);
  private readonly redisUrl = `redis://${
    process.env.REDIS_HOST ?? 'localhost'
  }`;

  public readonly commentExpirationTimeoutSec = hours(5, 'S');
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

  public async deleteCachedCommentKeys(): Promise<any> {
    const commentKeys = await this.getCachedCommentKeys();
    for (const commentKey of commentKeys) {
      await this.redisClient.del(commentKey);
    }
  }

  public async getActiveThreads(): Promise<RedisCachedThread[]> {
    const redisResult = await this.redisClient.keys(
      getAllRedisKeys(RedisKey.THREAD),
    );
    const threads = await Promise.all(
      redisResult.map(async (res) => {
        extractRedisKey(RedisKey.THREAD, res);
        const realId = extractRedisKey(RedisKey.THREAD, res);
        const forumId = await this.redisClient.get(res);
        return { forumId, threadId: realId };
      }),
    );
    return threads;
  }

  public async getCachedCommentKeys(): Promise<string[]> {
    return await this.redisClient.keys(searchRedisKeys(RedisKey.COMMENT));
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

  public isReady(): boolean {
    return this.redisClient?.isReady ?? false;
  }

  public async publishBulkComments(comments: DisqusComment[]) {
    const commsntsMsg = JSON.stringify(comments);
    await this.redisClient.publish(RedisTopic.BULK_COMMENTS, commsntsMsg);
  }

  public async publishComment(comment: DisqusComment) {
    const commentMsg = JSON.stringify(comment);
    await this.redisClient.publish(RedisTopic.COMMENTS, commentMsg);
  }

  public async publishVote(vote: DisqusVote) {
    const voteMsg = JSON.stringify(vote);
    await this.redisClient.publish(RedisTopic.VOTES, voteMsg);
  }

  // #endregion Public Methods (14)

  // #region Private Methods (4)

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
