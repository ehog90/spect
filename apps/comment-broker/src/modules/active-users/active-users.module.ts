import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';

import { KafkaModule } from '../kafka/kafka.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { NewCommentActiveUsersHandler } from './handlers/new.comment.handler';
import { RecentActiveUsersService } from './services/recent-active-users/recent-active-users.service';

@Module({
  imports: [RedisCacheModule, KafkaModule, CqrsModule],
  providers: [RecentActiveUsersService, NewCommentActiveUsersHandler],
  exports: [RecentActiveUsersService],
})
export class ActiveUsersModule {}
