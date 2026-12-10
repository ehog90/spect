import { Logger } from '@nestjs/common';
import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { KafkaProducerService } from '../../kafka/services/kafka-producer/kafka-producer.service';
import { NewCommentEvent } from '../../message-broker/events/new.comment.event';

@EventsHandler(NewCommentEvent)
export class NewCommentEventHandler implements IEventHandler<NewCommentEvent> {
  private readonly logger = new Logger(NewCommentEventHandler.name);

  constructor(private readonly kafkaProducerService: KafkaProducerService) {}

  handle(event: NewCommentEvent) {
    // Not awaited by the event bus: a rejection here would be unhandled and crash the process.
    return this.kafkaProducerService
      .publishComment(event.comment)
      .catch((error) =>
        this.logger.error(
          `❌ Failed to publish comment ${event.comment.commentBody.disqusId}: ${error}`,
        ),
      );
  }
}
