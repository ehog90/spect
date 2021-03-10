import { Injectable, Logger } from '@nestjs/common';
import { createClient, RedisClient } from 'redis';
import { Subject } from 'rxjs';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { RedisTopic } from '../../entities/redis-topics';
import { DisqusComment } from '../../entities/shared/comment';

@Injectable()
export class CommentSubscriberService {
  // #region Properties (3)

  private readonly logger = new Logger(CommentSubscriberService.name);

  public readonly incomingUsersSubject = new Subject<string>();
  public readonly redisClient: RedisClient;

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(private readonly dao: DaoService) {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST ?? 'localhost',
    });
    this.redisClient.on('error', this.onRedisError.bind(this));
    this.redisClient.on('connect', this.onRedisConnect.bind(this));
    this.redisClient.subscribe(RedisTopic.COMMENTS);
    this.redisClient.on('message', this.onRedisMessageReceived.bind(this));
  }

  // #endregion Constructors (1)

  // #region Private Methods (4)

  private onCommentReceived(comment: DisqusComment) {
    this.logger.log(
      `Comment received: ${comment.commentBody.disqusId} (${comment.commentBody.author.displayName} from ${comment.forumId})`,
    );
    this.incomingUsersSubject.next(comment.commentBody.author.userId);
  }

  private onRedisConnect() {
    this.logger.log('Connected to redis.');
  }

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
  }

  private onRedisMessageReceived(channel: string, message: string) {
    if (RedisTopic.COMMENTS === channel) {
      this.onCommentReceived(JSON.parse(message) as DisqusComment);
    }
  }

  // #endregion Private Methods (4)
}
