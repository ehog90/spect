import { Module } from '@nestjs/common';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { CommentDeduperService } from './comment-deduper/comment-deduper.service';

@Module({
  providers: [CommentDeduperService],
  exports: [CommentDeduperService],
  imports: [RedisCacheModule],
})
export class CommentBrokerModule {}
