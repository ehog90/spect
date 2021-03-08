import { Injectable, Logger } from '@nestjs/common';
import { createClient, RedisClient } from 'redis';
import { DisqusPost } from 'src/interfaces/rest/post';
import { promisify } from 'util';

@Injectable()
export class RedisCacheService {
  // #region Properties (10)

  private readonly logger = new Logger(RedisCacheService.name);

  public readonly commentExpirationTimeoutSec = 1800;
  public readonly commentPrefix = 'c_';
  public readonly globalPrefix = 'sp_';
  public readonly redisClient: RedisClient;
  public readonly threadExpirationTimeoutSec = 60 * 60 * 6;
  public readonly threadPrefix = 't_';

  public getAsync: (string) => Promise<string>;
  public keysAsync: (string) => Promise<string[]>;
  public setexAsync: (key, expiration, value) => Promise<any>;
  public ttlAsync: (string, number) => Promise<string>;

  // #endregion Properties (10)

  // #region Constructors (1)

  constructor() {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST ?? 'localhost',
      prefix: this.globalPrefix,
    });

    this.getAsync = promisify(this.redisClient.get).bind(this.redisClient);
    this.setexAsync = promisify(this.redisClient.setex).bind(this.redisClient);
    this.keysAsync = promisify(this.redisClient.keys).bind(this.redisClient);
    this.redisClient.on('error', this.onRedisError.bind(this));
    this.redisClient.on('connect', this.onRedisError.bind(this));
  }

  // #endregion Constructors (1)

  // #region Public Methods (3)

  public async addCommentToCache(comment: DisqusPost) {
    await this.setexAsync(
      `${this.commentPrefix}${comment.id}`,
      this.commentExpirationTimeoutSec,
      'TRUE',
    );
  }

  public async addThreadToCache(threadId: string) {
    await this.setexAsync(
      `${this.threadPrefix}${threadId}`,
      this.threadExpirationTimeoutSec,
      'TRUE',
    );
  }

  public async addThreadsToCache(threadIds: string[]) {
    for (const threadId of threadIds) {
      await this.addThreadToCache(threadId);
    }
  }

  public async getActiveThreads(): Promise<string[]> {
    const redisResult = await this.keysAsync(
      `${this.globalPrefix}${this.threadPrefix}*`,
    );
    const threadIds = redisResult.map((x) =>
      x.substr(this.threadPrefix.length + this.globalPrefix.length),
    );
    return threadIds;
  }

  public async isCommentInCache(comment: DisqusPost) {
    const result = await this.getAsync(`${this.commentPrefix}${comment.id}`);
    return result != null;
  }

  // #endregion Public Methods (3)

  // #region Private Methods (1)

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
  }

  // #endregion Private Methods (1)
}
