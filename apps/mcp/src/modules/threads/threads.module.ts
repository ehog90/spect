import { Module } from '@nestjs/common';

import { ActivityPrompts } from './prompts/activity.prompts';
import { ForumCommentTools } from './tools/forum-comment.tools';
import { ThreadRepositoryService } from './services/thread-repository.service';
import { ThreadTools } from './tools/thread.tools';
import { VoteRepositoryService } from './services/vote-repository.service';
import { VoteTools } from './tools/vote.tools';

/** Threads, forum comments, votes and the activity prompts. */
@Module({
  providers: [
    ThreadRepositoryService,
    VoteRepositoryService,
    ThreadTools,
    ForumCommentTools,
    VoteTools,
    ActivityPrompts,
  ],
})
export class ThreadsModule {}
