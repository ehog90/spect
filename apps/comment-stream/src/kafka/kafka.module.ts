import { Module } from '@nestjs/common';
import { LiveEventsModule } from '../gateway/live-events.module.js';
import { CommentConsumerService } from './comment-consumer.service.js';

@Module({
  imports: [LiveEventsModule],
  providers: [CommentConsumerService],
})
export class KafkaModule {}