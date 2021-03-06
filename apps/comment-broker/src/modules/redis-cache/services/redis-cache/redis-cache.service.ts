import { Injectable, Logger } from '@nestjs/common';
import { createClient, RedisClient } from 'redis';
import { DisqusPost } from 'src/interfaces/disqus';
import { promisify } from 'util';

@Injectable()
export class RedisCacheService {
  private readonly logger = new Logger(RedisCacheService.name);
  public readonly globalPrefix = 'sp_';
  public readonly commentPrefix = 'c_';
  public readonly redisClient: RedisClient;
  public getAsync: (string) => Promise<string>;
  public setexAsync: (key, expiration, value) => Promise<any>;
  public ttlAsync: (string, number) => Promise<string>;
  public readonly expirationSeconds = 1800;

  constructor() {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST ?? 'localhost',
      prefix: this.globalPrefix,
    });

    this.getAsync = promisify(this.redisClient.get).bind(this.redisClient);
    this.setexAsync = promisify(this.redisClient.setex).bind(this.redisClient);
    this.redisClient.on('error', this.onRedisError.bind(this));
    this.redisClient.on('connect', this.onRedisError.bind(this));
  }

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
  }

  public async isCommentInCache(comment: DisqusPost) {
    const result = await this.getAsync(`{this.commentPrefix}${comment.id}`);
    return result != null;
  }

  public async addCommentToCache(comment: DisqusPost) {
    const result = await this.setexAsync(
      `{this.commentPrefix}${comment.id}`,
      this.expirationSeconds,
      'TRUE',
    );
    return result != null;
  }
}
