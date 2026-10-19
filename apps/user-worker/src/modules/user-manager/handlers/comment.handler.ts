import { Logger } from '@nestjs/common';
import { EventsHandler, IEventHandler } from '@nestjs/cqrs';

import { CommentEvent } from '../../redis-cache/events/comment.event';
import { UserManagerService } from '../../user-manager/services/user-manager/user-manager.service';

@EventsHandler(CommentEvent)
export class CommentEventHandler implements IEventHandler<CommentEvent> {
  private readonly logger = new Logger(CommentEventHandler.name);

  constructor(private readonly userManagerService: UserManagerService) {}

  async handle(event: CommentEvent) {
    try {
      await this.userManagerService.handleCommentReceived(event.comment);
    } catch (error) {
      this.logger.error(
        `Failed to process comment ${event.comment.commentBody.disqusId}: ${error}`,
      );
    }
  }
}
