import { Logger } from '@nestjs/common';
import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { KafkaProducerService } from '../../kafka/services/kafka-producer/kafka-producer.service';
import { TypingEvent } from '../../message-broker/events/typing.event';

@EventsHandler(TypingEvent)
export class TypingEventHandler implements IEventHandler<TypingEvent> {
  private readonly logger = new Logger(TypingEventHandler.name);

  constructor(private readonly kafkaProducerService: KafkaProducerService) {}

  handle(event: TypingEvent) {
    // Not awaited by the event bus: a rejection here would be unhandled and crash the process.
    return this.kafkaProducerService
      .publishTyping(event.typing, event.forumId)
      .catch((error) =>
        this.logger.error(
          `❌ Failed to publish typing in thread ${event.typing.thread}: ${error}`,
        ),
      );
  }
}
