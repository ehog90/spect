import { RedisTopic } from '@ehog90/spect-entities';
import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';
import { createClient, RedisClientType } from 'redis';

import { DisqusComment } from '../../entities/shared/comment';
import { CommentEvent } from '../../events/comment.event';

@Injectable()
export class CommentSubscriberService
  implements OnModuleInit, OnApplicationShutdown
{
  // #region Properties (3)

  private readonly logger = new Logger(CommentSubscriberService.name);
  private readonly redisUrl = `redis://${
    process.env.REDIS_HOST ?? 'localhost'
  }`;
  public redisClient: RedisClientType<any>;
  private subscriber: RedisClientType<any>;

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(private readonly eventBus: EventBus) {}

  public async onModuleInit(): Promise<void> {
    await this.setupRedis();
  }

  private async setupRedis() {
    this.redisClient = createClient({
      url: this.redisUrl,
    });
    this.redisClient.on('error', (err) => this.onRedisError(err));
    this.redisClient.on('connect', () => this.onRedisConnect());
    await this.redisClient.connect();
    await this.waitForRedisReady(this.redisClient);

    const subscriber = this.redisClient.duplicate();
    this.subscriber = subscriber;
    await subscriber.connect();
    await this.waitForRedisReady(subscriber);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    subscriber.subscribe(RedisTopic.COMMENTS, (message, channel) => {
      this.onCommentReceived(JSON.parse(message));
    });
  }

  private async waitForRedisReady(client: RedisClientType<any>): Promise<void> {
    while (true) {
      try {
        await client.ping();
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

  public async onApplicationShutdown(): Promise<void> {
    if (this.subscriber?.isOpen) {
      await this.subscriber.quit();
    }
    if (this.redisClient?.isOpen) {
      await this.redisClient.quit();
    }
  }

  // #endregion Constructors (1)

  // #region Private Methods (4)

  private onCommentReceived(comment: DisqusComment) {
    this.logger.log(
      `💬 Comment received: ${comment.commentBody.disqusId} (${comment.commentBody.author.displayName} from ${comment.forumId})`,
    );
    this.eventBus.publish(new CommentEvent(comment));
  }

  private onRedisConnect() {
    this.logger.log(`Connected to redis: ${this.redisUrl}`);
  }

  private onRedisError(error) {
    this.logger.error(`Redis error: ${error} on ${this.redisUrl}`);
  }

  // #endregion Private Methods (4)
}
