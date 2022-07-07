import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { BulkNewCommentsEvent } from '../../message-broker/events/bulk-new.comments.event';
import { RedisCacheService } from '../../redis-cache/services/redis-cache/redis-cache.service';

@EventsHandler(BulkNewCommentsEvent)
export class BulkNewCommentsEventHandler
  implements IEventHandler<BulkNewCommentsEvent>
{
  constructor(private readonly redisCacheService: RedisCacheService) {}

  handle(event: BulkNewCommentsEvent) {
    this.redisCacheService.publishBulkComments(event.comments);
  }
}
