import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { VoteEvent } from '../../message-broker/events/vote.event';
import { RedisCacheService } from '../../redis-cache/services/redis-cache/redis-cache.service';

@EventsHandler(VoteEvent)
export class VoteEventHandler implements IEventHandler<VoteEvent> {
  constructor(private readonly redisCacheService: RedisCacheService) {}

  handle(event: VoteEvent) {
    this.redisCacheService.publishVote(event.vote);
  }
}
