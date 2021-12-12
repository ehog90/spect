import { RedisTopic } from '@ehog90/spect-entities';
import { Injectable, Logger } from '@nestjs/common';
import { createClient } from 'redis';
import { RedisClientType } from '@node-redis/client/dist/lib/client';
import { Subject } from 'rxjs';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { DisqusComment } from '../../entities/shared/comment';

@Injectable()
export class CommentSubscriberService {
  // #region Properties (3)

  private readonly logger = new Logger(CommentSubscriberService.name);
  private readonly redisUrl = `redis://${
    process.env.REDIS_HOST ?? 'localhost'
  }`;

  public readonly incomingCommentsSubject = new Subject<DisqusComment>();
  public redisClient: RedisClientType<any>;

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(private readonly dao: DaoService) {
    this.setupRedis();
  }

  private async setupRedis() {
    this.redisClient = createClient({
      url: this.redisUrl,
    });
    this.redisClient.on('error', (err) => this.onRedisError(err));
    this.redisClient.on('connect', () => this.onRedisConnect());
    await this.redisClient.connect();

    const subscriber = this.redisClient.duplicate();
    await subscriber.connect();
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    subscriber.subscribe(RedisTopic.COMMENTS, (message, channel) => {
      this.onCommentReceived(JSON.parse(message));
    });
  }

  // #endregion Constructors (1)

  // #region Private Methods (4)

  private onCommentReceived(comment: DisqusComment) {
    this.logger.log(
      `Comment received: ${comment.commentBody.disqusId} (${comment.commentBody.author.displayName} from ${comment.forumId})`,
    );
    this.incomingCommentsSubject.next(comment);
  }

  private onRedisConnect() {
    this.logger.log(`Connected to redis: ${this.redisUrl}`);
  }

  private onRedisError(error) {
    this.logger.error(`Redis error: ${error} on ${this.redisUrl}`);
  }

  // #endregion Private Methods (4)
}
