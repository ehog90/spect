import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { NewCommentEvent } from '../../message-broker/events/new.comment.event';
import { RedisCacheService } from '../../redis-cache/services/redis-cache/redis-cache.service';

@EventsHandler(NewCommentEvent)
export class NewCommentEventHandler implements IEventHandler<NewCommentEvent> {
  constructor(private readonly redisCacheService: RedisCacheService) {}

  handle(event: NewCommentEvent) {
    this.redisCacheService.publishComment(event.comment);
  }
}
