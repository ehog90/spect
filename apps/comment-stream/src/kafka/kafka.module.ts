import { Module } from '@nestjs/common';
import { LiveEventsModule } from '../gateway/live-events.module.js';
import { CommentConsumerService } from './comment-consumer.service.js';
import { LiveThreadsConsumerService } from './live-threads-consumer.service.js';

@Module({
  imports: [LiveEventsModule],
  providers: [CommentConsumerService, LiveThreadsConsumerService],
})
export class KafkaModule {}