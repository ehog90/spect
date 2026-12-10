import { SpectDbModule } from '@ehog90/spect-db';
import { Module } from '@nestjs/common';

import { ActivityPrompts } from './prompts/activity.prompts';
import { ForumCommentTools } from './tools/forum-comment.tools';
import { ThreadTools } from './tools/thread.tools';
import { VoteTools } from './tools/vote.tools';

/** Threads, forum comments, votes and the activity prompts. */
@Module({
  imports: [SpectDbModule],
  providers: [
    ThreadTools,
    ForumCommentTools,
    VoteTools,
    ActivityPrompts,
  ],
})
export class ThreadsModule {}
