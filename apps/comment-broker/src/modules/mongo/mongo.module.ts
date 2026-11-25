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

import { DaoService } from './services/dao/dao.service';

const mongoUrl = process.env.MONGO_HOST ?? 'localhost';
@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`, {
      // This service only reads from Mongo; never build/ensure indexes on boot.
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
  providers: [DaoService],
  exports: [DaoService, MongooseModule],
})
export class MongoModule {}
