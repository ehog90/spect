import {
  Comment,
  CommentSchema,
  Regoring,
  RegoringSchema,
  Thread,
  ThreadSchema,
  WatchedForum,
  WatchedForumSchema,
} from '@ehog90/spect-entities';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CommentRepositoryService } from './services/comment-repository.service';
import { ForumRepositoryService } from './services/forum-repository.service';
import { ThreadRepositoryService } from './services/thread-repository.service';
import { VoteRepositoryService } from './services/vote-repository.service';

const REPOSITORIES = [
  CommentRepositoryService,
  ForumRepositoryService,
  ThreadRepositoryService,
  VoteRepositoryService,
];

/**
 * The read queries over the comment archive (comments, regorings, threads, votes, watched forums). The app opens the
 * connection with `MongooseModule.forRoot`; this module registers the models it reads and exports the repositories.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Comment.name, schema: CommentSchema },
      { name: Regoring.name, schema: RegoringSchema },
      { name: Thread.name, schema: ThreadSchema },
      { name: WatchedForum.name, schema: WatchedForumSchema },
    ]),
  ],
  providers: REPOSITORIES,
  exports: REPOSITORIES,
})
export class SpectDbModule {}
