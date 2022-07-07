import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';

import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { BulkNewCommentsEventHandler } from './handlers/bulk-new.comments.handler';
import { NewCommentEventHandler } from './handlers/new.comment.handler';
import { VoteEventHandler } from './handlers/vote.handler';
import { CommentManagerService } from './services/comment-manager/comment-manager.service';

@Module({
  providers: [
    CommentManagerService,
    BulkNewCommentsEventHandler,
    NewCommentEventHandler,
    VoteEventHandler,
  ],
  exports: [CommentManagerService],
  imports: [RedisCacheModule, CqrsModule],
})
export class MessageBrokerModule {}
