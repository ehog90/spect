import { Module } from '@nestjs/common';
import { LiveEventsModule } from '../gateway/live-events.module.js';
import { BackfillProgressConsumerService } from './backfill-progress-consumer.service.js';
import { CommentConsumerService } from './comment-consumer.service.js';
import { ContainerMetricsConsumerService } from './container-metrics-consumer.service.js';
import { LiveThreadsConsumerService } from './live-threads-consumer.service.js';
import { RecentActiveUsersConsumerService } from './recent-active-users-consumer.service.js';
import { OutdatedUsersBackfillProgressConsumerService } from './outdated-users-backfill-progress-consumer.service.js';

@Module({
  imports: [LiveEventsModule],
  providers: [
    CommentConsumerService,
    LiveThreadsConsumerService,
    BackfillProgressConsumerService,
    RecentActiveUsersConsumerService,
    OutdatedUsersBackfillProgressConsumerService,
    ContainerMetricsConsumerService,
  ],
})
export class KafkaModule {}
