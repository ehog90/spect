import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { KafkaProducerService } from '../../kafka/services/kafka-producer/kafka-producer.service';
import { VoteEvent } from '../../message-broker/events/vote.event';

@EventsHandler(VoteEvent)
export class VoteEventHandler implements IEventHandler<VoteEvent> {
  constructor(private readonly kafkaProducerService: KafkaProducerService) {}

  handle(event: VoteEvent) {
    this.kafkaProducerService.publishVote(event.vote);
  }
}
