import { Injectable, Logger } from '@nestjs/common';
import { createClient, RedisClient } from 'redis';
import { DisqusThread } from 'src/interfaces/rest/thread';
import { DisqusComment } from 'src/interfaces/shared/comment';
import { DisqusVote } from 'src/interfaces/shared/vote';
import { hours, minutes } from 'src/utils/time';
import { promisify } from 'util';
import { RedisKey } from '../../entities/redis-keys';
import { RedisTopic } from '../../entities/redis-topics';
import { CachedThread } from '../../entities/thread';
import {
  extractRedisKey,
  getAllRedisKeys,
  getRedisKey,
  searchRedisKeys,
} from '../../utils/redis-key.utils';

@Injectable()
export class RedisCacheService {
  // #region Properties (10)

  private readonly logger = new Logger(RedisCacheService.name);

  public readonly commentExpirationTimeoutSec = hours(5, 'S');
  public readonly voteExpirationTimeoutSec = minutes(1, 'S');
  public readonly redisClient: RedisClient;
  public readonly threadExpirationTimeoutSec = hours(5, 'S');
  public getAsync: (string) => Promise<string>;
  public keysAsync: (string) => Promise<string[]>;
  public setexAsync: (key, expiration, value) => Promise<any>;
  public publishAsync: (channel, value) => Promise<number>;
  public delAsync: (string) => Promise<number>;

  // #endregion Properties (10)

  // #region Constructors (1)

  constructor() {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST ?? 'localhost',
    });
    this.getAsync = promisify(this.redisClient.get).bind(this.redisClient);
    this.delAsync = promisify(this.redisClient.del).bind(this.redisClient);
    this.setexAsync = promisify(this.redisClient.setex).bind(this.redisClient);
    this.keysAsync = promisify(this.redisClient.keys).bind(this.redisClient);
    this.publishAsync = promisify(this.redisClient.publish).bind(
      this.redisClient,
    );

    this.redisClient.on('error', this.onRedisError.bind(this));
    this.redisClient.on('connect', this.onRedisConnect.bind(this));
  }

  // #endregion Constructors (1)

  // #region Public Methods (3)

  public async addCommentToCache(comment: DisqusComment) {
    await this.addCommentKeyToCache(comment.commentBody.disqusId);
  }

  public async addCommentKeyToCache(commentId: string) {
    await this.setexAsync(
      getRedisKey(RedisKey.COMMENT, commentId),
      this.commentExpirationTimeoutSec,
      'TRUE',
    );
  }

  public async addVoteKeyToCache(voteId: string) {
    await this.setexAsync(
      getRedisKey(RedisKey.VOTE, voteId),
      this.voteExpirationTimeoutSec,
      'TRUE',
    );
  }

  public async addCommentWithThreadToCache(comment: DisqusComment) {
    await this.addCommentToCache(comment);
    await this.addThreadToCache(comment.threadBody.threadId, comment.forumId);
  }

  public async addThreadToCache(threadId: string, forumId: string) {
    await this.setexAsync(
      getRedisKey(RedisKey.THREAD, threadId),
      this.threadExpirationTimeoutSec,
      forumId,
    );
  }

  public async addThreadsToCache(threads: DisqusThread[]) {
    for (const thread of threads) {
      await this.addThreadToCache(thread.id, thread.forum);
    }
  }

  public async getActiveThreads(): Promise<CachedThread[]> {
    const redisResult = await this.keysAsync(getAllRedisKeys(RedisKey.THREAD));
    const threads = await Promise.all(
      redisResult.map(async (res) => {
        extractRedisKey(RedisKey.THREAD, res);
        const realId = extractRedisKey(RedisKey.THREAD, res);
        const forumId = await this.getAsync(res);
        return { forumId, threadId: realId };
      }),
    );
    return threads;
  }

  public async isCommentInCache(commentId: string) {
    const result = await this.getAsync(
      getRedisKey(RedisKey.COMMENT, commentId),
    );
    return result != null;
  }

  public async getCachedCommentKeys(): Promise<string[]> {
    return await this.keysAsync(searchRedisKeys(RedisKey.COMMENT));
  }

  public async deleteCachedCommentKeys(): Promise<any> {
    const commentKeys = await this.getCachedCommentKeys();
    for (const commentKey of commentKeys) {
      await this.delAsync(commentKey);
    }
  }

  public async isVoteInCache(voteId: string) {
    const result = await this.getAsync(getRedisKey(RedisKey.VOTE, voteId));
    return result != null;
  }

  // #endregion Public Methods (3)

  // #region Private Methods (1)

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
  }

  private onRedisConnect() {
    this.logger.log('Connected to redis.');
  }

  public publishComment(comment: DisqusComment) {
    const commentMsg = JSON.stringify(comment);
    this.publishAsync(RedisTopic.COMMENTS, commentMsg);
  }

  public publishVote(vote: DisqusVote) {
    const voteMsg = JSON.stringify(vote);
    this.publishAsync(RedisTopic.VOTES, voteMsg);
  }

  public publishBulkComments(comments: DisqusComment[]) {
    const commsntsMsg = JSON.stringify(comments);
    this.publishAsync(RedisTopic.BULK_COMMENTS, commsntsMsg);
  }

  // #endregion Private Methods (1)
}
