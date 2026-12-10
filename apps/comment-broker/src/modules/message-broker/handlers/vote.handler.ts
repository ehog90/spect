import { Logger } from '@nestjs/common';
import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { KafkaProducerService } from '../../kafka/services/kafka-producer/kafka-producer.service';
import { VoteEvent } from '../../message-broker/events/vote.event';

@EventsHandler(VoteEvent)
export class VoteEventHandler implements IEventHandler<VoteEvent> {
  private readonly logger = new Logger(VoteEventHandler.name);

  constructor(private readonly kafkaProducerService: KafkaProducerService) {}

  handle(event: VoteEvent) {
    // Not awaited by the event bus: a rejection here would be unhandled and crash the process.
    return this.kafkaProducerService
      .publishVote(event.vote)
      .catch((error) =>
        this.logger.error(
          `❌ Failed to publish vote ${event.vote.voteId}: ${error}`,
        ),
      );
  }
}
