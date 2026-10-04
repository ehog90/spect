import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { KafkaProducerService } from '../../kafka/services/kafka-producer/kafka-producer.service';
import { TypingEvent } from '../../message-broker/events/typing.event';

@EventsHandler(TypingEvent)
export class TypingEventHandler implements IEventHandler<TypingEvent> {
  constructor(private readonly kafkaProducerService: KafkaProducerService) {}

  handle(event: TypingEvent) {
    this.kafkaProducerService.publishTyping(event.typing, event.forumId);
  }
}
