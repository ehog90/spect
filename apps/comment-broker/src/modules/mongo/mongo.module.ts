import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommentsTtl } from './entities/comment';
import { WatchedForum } from './entities/watched-forum';
import { DaoService } from './services/dao/dao.service';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'mongodb',
      host: process.env.MONGO_HOST ?? 'localhost',
      port: 27017,
      entities: [WatchedForum, CommentsTtl],
      database: 'disqus-finder-dotnet',
    }),
    TypeOrmModule.forFeature([WatchedForum, CommentsTtl]),
  ],
  providers: [DaoService],
  exports: [DaoService],
})
export class MongoModule {}
