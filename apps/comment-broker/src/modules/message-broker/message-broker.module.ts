import { Module } from '@nestjs/common';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { CommentManagerService } from './comment-manager/comment-manager.service';

@Module({
  providers: [CommentManagerService],
  exports: [CommentManagerService],
  imports: [RedisCacheModule],
})
export class MessageBrokerModule {}
