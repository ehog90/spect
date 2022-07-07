import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { CommentEvent } from '../../redis-cache/events/comment.event';
import { UserManagerService } from '../../user-manager/services/user-manager/user-manager.service';

@EventsHandler(CommentEvent)
export class CommentEventHandler implements IEventHandler<CommentEvent> {
  constructor(private readonly userManagerService: UserManagerService) {}

  handle(event: CommentEvent) {
    this.userManagerService.handleCommentReceived(event.comment);
  }
}
