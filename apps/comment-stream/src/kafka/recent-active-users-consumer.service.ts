import { Injectable } from '@nestjs/common';
import { KafkaClientService } from '@ehog90/spect-kafka';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { RecentActiveUsersMessage } from '../types/live-events.types.js';
import { SnapshotTopicConsumer } from './snapshot-topic-consumer.js';

@Injectable()
export class RecentActiveUsersConsumerService extends SnapshotTopicConsumer<RecentActiveUsersMessage> {
  constructor(
    private readonly liveEventsGateway: LiveEventsGateway,
    kafkaClient: KafkaClientService,
  ) {
    super({ topic: 'recent_active_users', groupSuffix: 'recent-active-users' }, kafkaClient);
  }

  protected emitSnapshot(snapshot: RecentActiveUsersMessage): void {
    this.liveEventsGateway.emitRecentActiveUsers(snapshot);
  }
}
