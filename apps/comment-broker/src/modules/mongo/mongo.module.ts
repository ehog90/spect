import {
  Comment,
  CommentSchema,
  Thread,
  ThreadSchema,
  WatchedForum,
  WatchedForumSchema,
} from '@ehog90/spect-entities';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CommentDataService } from './services/comment-data.service';
import { ThreadDataService } from './services/thread-data.service';
import { WatchedForumDataService } from './services/watched-forum-data.service';

const mongoUrl = process.env.MONGO_HOST ?? 'localhost';
@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`, {
      // This service only writes `threads.streamingTimeWindows`; never build/ensure indexes on boot.
      autoIndex: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    }),
    MongooseModule.forFeature([
      { name: Comment.name, schema: CommentSchema },
      { name: WatchedForum.name, schema: WatchedForumSchema },
      { name: Thread.name, schema: ThreadSchema },
    ]),
  ],
  providers: [CommentDataService, ThreadDataService, WatchedForumDataService],
  exports: [
    CommentDataService,
    ThreadDataService,
    WatchedForumDataService,
    MongooseModule,
  ],
})
export class MongoModule {}
