import {
  Comment,
  CommentTtlSchema,
  WatchedForum,
  WatchedForumSchema,
} from '@ehog90/spect-entities/mongo';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { DaoService } from './services/dao/dao.service';

const mongoUrl = process.env.MONGO_HOST ?? 'localhost';
@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`),
    MongooseModule.forFeature([
      { name: Comment.name, schema: CommentTtlSchema },
      { name: WatchedForum.name, schema: WatchedForumSchema },
    ]),
  ],
  providers: [DaoService],
  exports: [DaoService, MongooseModule],
})
export class MongoModule {}
