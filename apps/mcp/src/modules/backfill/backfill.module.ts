import { Module } from '@nestjs/common';

import { BackfillTools } from './tools/backfill.tools';
import { CommentBrokerClient } from './services/comment-broker-client.service';
import { KafkaMessagingService } from './services/kafka-messaging.service';

/** start_user_backfill (Kafka) and start_comment_backfill (comment broker). */
@Module({
  providers: [KafkaMessagingService, CommentBrokerClient, BackfillTools],
})
export class BackfillModule {}
