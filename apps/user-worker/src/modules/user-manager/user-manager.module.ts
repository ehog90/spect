import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ScheduleModule } from '@nestjs/schedule';

import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from '../mongo/mongo.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { CacheController } from './controllers/cache/cache.controller';
import { UserManagerController } from './controllers/user-manager/user-manager.controller';
import { CommentEventHandler } from './handlers/comment.handler';
import { UserManagerService } from './services/user-manager/user-manager.service';

@Module({
  providers: [UserManagerService, CommentEventHandler],
  imports: [
    CqrsModule,
    MongoModule,
    RedisCacheModule,
    DisqusFetcherModule,
    ScheduleModule.forRoot(),
  ],
  exports: [UserManagerService],
  controllers: [UserManagerController, CacheController],
})
export class UserManagerModule {}
