import { Injectable } from '@nestjs/common';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { RecentActiveUsersMessage } from '../types/live-events.types.js';
import { SnapshotTopicConsumer } from './snapshot-topic-consumer.js';

@Injectable()
export class RecentActiveUsersConsumerService extends SnapshotTopicConsumer<RecentActiveUsersMessage> {
  constructor(private readonly liveEventsGateway: LiveEventsGateway) {
    super({ topic: 'recent_active_users', groupSuffix: 'recent-active-users' });
  }

  protected emitSnapshot(snapshot: RecentActiveUsersMessage): void {
    this.liveEventsGateway.emitRecentActiveUsers(snapshot);
  }
}
