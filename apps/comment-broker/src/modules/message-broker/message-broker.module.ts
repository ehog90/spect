import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';

import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { EnricherModule } from '../enricher/enricher.module';
import { KafkaModule } from '../kafka/kafka.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { NewCommentEventHandler } from './handlers/new.comment.handler';
import { TypingEventHandler } from './handlers/typing.handler';
import { VoteEventHandler } from './handlers/vote.handler';
import { CommentManagerService } from './services/comment-manager/comment-manager.service';

@Module({
  providers: [
    CommentManagerService,
    NewCommentEventHandler,
    VoteEventHandler,
    TypingEventHandler,
  ],
  exports: [CommentManagerService],
  imports: [
    RedisCacheModule,
    KafkaModule,
    CqrsModule,
    DisqusFetcherModule,
    EnricherModule,
  ],
})
export class MessageBrokerModule {}
