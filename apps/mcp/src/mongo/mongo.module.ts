import {
  Comment,
  CommentSchema,
  Regoring,
  RegoringSchema,
  Thread,
  ThreadSchema,
  TimestampedVote,
  TimestampedVoteSchema,
  User,
  UserSchema,
  WatchedForum,
  WatchedForumSchema,
} from '@ehog90/spect-entities';
import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ForumDao } from './forum.dao';

const readInt = (name: string, fallback: number, min: number): number => {
  const value = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(value) && value >= min ? value : fallback;
};

const host = process.env.MONGO_HOST ?? 'localhost';
const port = process.env.MONGO_PORT ?? '27017';

/** The same MongoDB as the other services (MONGO_HOST / MONGO_PORT / MONGO_*_POOL_*), read only. */
@Global()
@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${host}:${port}/disqus-finder-dotnet`, {
      // The indexes belong to the services that write the collections.
      autoIndex: false,
      autoCreate: false,
      maxPoolSize: readInt('MONGO_MAX_POOL_SIZE', 20, 1),
      minPoolSize: readInt('MONGO_MIN_POOL_SIZE', 0, 0),
      maxConnecting: readInt('MONGO_MAX_CONNECTING', 2, 1),
      maxIdleTimeMS: readInt('MONGO_MAX_IDLE_SECONDS', 60, 1) * 1000,
      serverSelectionTimeoutMS: 5000,
    }),
    MongooseModule.forFeature([
      { name: Comment.name, schema: CommentSchema },
      { name: Regoring.name, schema: RegoringSchema },
      { name: Thread.name, schema: ThreadSchema },
      { name: TimestampedVote.name, schema: TimestampedVoteSchema },
      { name: User.name, schema: UserSchema },
      { name: WatchedForum.name, schema: WatchedForumSchema },
    ]),
  ],
  providers: [ForumDao],
  exports: [MongooseModule, ForumDao],
})
export class MongoModule {}
