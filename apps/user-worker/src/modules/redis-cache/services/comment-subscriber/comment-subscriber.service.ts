import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';

import { KafkaService } from '../../../kafka/services/kafka/kafka.service';
import { DisqusComment } from '../../entities/shared/comment';
import { CommentEvent } from '../../events/comment.event';

const COMMENTS_RAW_TOPIC = 'comments_raw';

@Injectable()
export class CommentSubscriberService implements OnModuleInit {
  private readonly logger = new Logger(CommentSubscriberService.name);

  constructor(
    private readonly eventBus: EventBus,
    private readonly kafka: KafkaService,
  ) {}

  public async onModuleInit(): Promise<void> {
    await this.kafka.startConsumer<DisqusComment>({
      topic: COMMENTS_RAW_TOPIC,
      onMessage: (comment) => this.onCommentReceived(comment),
    });
  }

  private onCommentReceived(comment: DisqusComment) {
    this.logger.log(
      `💬 Comment received: ${comment.commentBody.disqusId} (${comment.commentBody.author.displayName} from ${comment.forumId})`,
    );
    this.eventBus.publish(new CommentEvent(comment));
  }
}
