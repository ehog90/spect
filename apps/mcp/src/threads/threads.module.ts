import { Module } from '@nestjs/common';

import { ActivityPrompts } from './activity.prompts';
import { ForumCommentTools } from './forum-comment.tools';
import { ThreadDao } from './thread.dao';
import { ThreadTools } from './thread.tools';
import { VoteDao } from './vote.dao';
import { VoteTools } from './vote.tools';

/** Threads, forum comments, votes and the activity prompts. */
@Module({
  providers: [
    ThreadDao,
    VoteDao,
    ThreadTools,
    ForumCommentTools,
    VoteTools,
    ActivityPrompts,
  ],
})
export class ThreadsModule {}
