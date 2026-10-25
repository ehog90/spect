import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { NewThreadEvent } from '../../message-broker/events/new.thread.event';
import { LiveStreamService } from '../services/live-stream/live-stream.service';

@EventsHandler(NewThreadEvent)
export class NewThreadEventHandler implements IEventHandler<NewThreadEvent> {
  constructor(private readonly liveStreamService: LiveStreamService) {}

  public async handle(event: NewThreadEvent) {
    await this.liveStreamService.ensureLiveStream(
      event.threadId,
      event.forumId,
      undefined,
      event.createdAt,
    );
  }
}
