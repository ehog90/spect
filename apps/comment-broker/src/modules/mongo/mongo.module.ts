import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CommentTtlSchema } from './schema/comment.schema';
import {
  WatchedForum,
  WatchedForumSchema,
} from './schema/watched-forum.schema';
import { DaoService } from './services/dao/dao.service';
import { Comment } from './schema/comment.schema';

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
  exports: [DaoService],
})
export class MongoModule {}
