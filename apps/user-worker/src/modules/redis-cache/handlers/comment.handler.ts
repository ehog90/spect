import { IEventHandler } from '@nestjs/cqrs';

import { UserManagerService } from '../../user-manager/services/user-manager/user-manager.service';
import { CommentEvent } from '../events/comment.event';

export class CommentEventHandler implements IEventHandler<CommentEvent> {
  constructor(private readonly userManagerService: UserManagerService) {}

  handle(event: CommentEvent) {
    this.userManagerService.handleCommentReceived(event.comment);
  }
}
