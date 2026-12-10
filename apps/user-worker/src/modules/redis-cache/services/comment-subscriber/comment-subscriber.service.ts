import { KafkaClientService, parseJsonMessage } from '@ehog90/spect-kafka';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';

import { DisqusComment } from '../../entities/shared/comment';
import { CommentEvent } from '../../events/comment.event';

const COMMENTS_RAW_TOPIC = 'comments_raw';

@Injectable()
export class CommentSubscriberService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CommentSubscriberService.name);

  constructor(
    private readonly eventBus: EventBus,
    private readonly kafkaClient: KafkaClientService,
  ) {}

  // On bootstrap, not on init: the CQRS event handlers are registered only then.
  // Not awaited: the consumer connects in the background and retries until Kafka is reachable.
  public onApplicationBootstrap(): void {
    void this.kafkaClient
      .createConsumer({
        groupId: this.kafkaClient.groupId(),
        topics: [COMMENTS_RAW_TOPIC],
        eachMessage: ({ message }) => {
          const comment = parseJsonMessage<DisqusComment>(message);
          if (comment) this.onCommentReceived(comment);
        },
      })
      .start();
  }

  private onCommentReceived(comment: DisqusComment) {
    this.logger.log(
      `💬 Comment received: ${comment.commentBody.disqusId} (${comment.commentBody.author.displayName} from ${comment.forumId})`,
    );
    this.eventBus.publish(new CommentEvent(comment));
  }
}
