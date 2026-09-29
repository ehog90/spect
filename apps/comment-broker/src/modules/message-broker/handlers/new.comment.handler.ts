import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { KafkaProducerService } from '../../kafka/services/kafka-producer/kafka-producer.service';
import { NewCommentEvent } from '../../message-broker/events/new.comment.event';

@EventsHandler(NewCommentEvent)
export class NewCommentEventHandler implements IEventHandler<NewCommentEvent> {
  constructor(private readonly kafkaProducerService: KafkaProducerService) {}

  handle(event: NewCommentEvent) {
    this.kafkaProducerService.publishComment(event.comment);
  }
}
