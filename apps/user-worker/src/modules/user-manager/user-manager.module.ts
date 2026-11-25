import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ScheduleModule } from '@nestjs/schedule';

import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from '../mongo/mongo.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { UserManagerController } from './controllers/user-manager/user-manager.controller';
import { UserController } from './controllers/user/user.controller';
import { UserModerationController } from './controllers/user-moderation/user-moderation.controller';
import { CommentEventHandler } from './handlers/comment.handler';
import { RefreshUserCacheHandler } from './handlers/refresh-user-cache.handler';
import { ClearUserCustomNameHandler } from './handlers/user-moderation/clear-user-custom-name.handler';
import { ClearUserLabelHandler } from './handlers/user-moderation/clear-user-label.handler';
import { FindFlagbottedUsersHandler } from './handlers/user-moderation/find-flagbotted-users.handler';
import { FindUsersByLabelHandler } from './handlers/user-moderation/find-users-by-label.handler';
import { SetUserBlockedHandler } from './handlers/user-moderation/set-user-blocked.handler';
import { SetUserFlagbotHandler } from './handlers/user-moderation/set-user-flagbot.handler';
import { SetUserCustomNameHandler } from './handlers/user-moderation/set-user-custom-name.handler';
import { SetUserLabelHandler } from './handlers/user-moderation/set-user-label.handler';
import { BackfillProgressPublisherService } from './services/backfill-progress-publisher/backfill-progress-publisher.service';
import { OutdatedUsersConsumerService } from './services/outdated-users-consumer/outdated-users-consumer.service';
import { UserManagerService } from './services/user-manager/user-manager.service';

@Module({
  providers: [
    UserManagerService,
    CommentEventHandler,
    BackfillProgressPublisherService,
    OutdatedUsersConsumerService,
    RefreshUserCacheHandler,
    SetUserLabelHandler,
    ClearUserLabelHandler,
    SetUserCustomNameHandler,
    ClearUserCustomNameHandler,
    SetUserBlockedHandler,
    SetUserFlagbotHandler,
    FindUsersByLabelHandler,
    FindFlagbottedUsersHandler,
  ],
  imports: [
    CqrsModule,
    MongoModule,
    RedisCacheModule,
    DisqusFetcherModule,
    ScheduleModule.forRoot(),
  ],
  exports: [UserManagerService],
  controllers: [
    UserManagerController,
    UserController,
    UserModerationController,
  ],
})
export class UserManagerModule {}
