import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { NewCommentEvent } from '../../message-broker/events/new.comment.event';
import { RecentActiveUsersService } from '../services/recent-active-users/recent-active-users.service';

@EventsHandler(NewCommentEvent)
export class NewCommentActiveUsersHandler implements IEventHandler<NewCommentEvent> {
  constructor(
    private readonly recentActiveUsersService: RecentActiveUsersService,
  ) {}

  handle(event: NewCommentEvent) {
    void this.recentActiveUsersService.recordComment(event.comment);
  }
}
