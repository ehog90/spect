import { Injectable, Logger } from '@nestjs/common';
import { createClient, RedisClient } from 'redis';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { RedisKey } from '../../entities/redis-keys';
import { RedisTopic } from '../../entities/redis-topics';
import { DisqusComment } from '../../entities/shared/comment';
import { RedisCacheService } from '../redis-cache/redis-cache.service';

@Injectable()
export class CommentSubscriberService {
  private readonly logger = new Logger(RedisCacheService.name);
  public readonly redisClient: RedisClient;

  constructor(private readonly dao: DaoService) {
    this.redisClient = createClient({
      host: process.env.REDIS_HOST,
    });
    this.redisClient.on('error', this.onRedisError.bind(this));
    this.redisClient.on('message', (channel, message) =>
      this.onRedisMessageReceived(channel, message),
    );
  }

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
  }

  private onRedisMessageReceived(channel: string, message: string) {
    if (RedisTopic.COMMENTS === channel) {
      this.onCommentReceived(JSON.parse(message) as DisqusComment);
    }
  }

  private onCommentReceived(comment: DisqusComment) {
    this.logger.log(
      `Comment received: ${comment.commentBody.disqusId} (${comment.commentBody.author.displayName} from ${comment.forumId})`,
    );
  }
}
