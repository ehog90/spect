import { Module } from '@nestjs/common';

import { BackfillTools } from './backfill.tools';
import { CommentBrokerClient } from './comment-broker.client';
import { KafkaMessagingService } from './kafka-messaging.service';

/** start_user_backfill (Kafka) and start_comment_backfill (comment broker). */
@Module({
  providers: [KafkaMessagingService, CommentBrokerClient, BackfillTools],
})
export class BackfillModule {}
