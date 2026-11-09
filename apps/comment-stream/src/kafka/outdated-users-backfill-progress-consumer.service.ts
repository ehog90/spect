import { Injectable } from '@nestjs/common';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { OutdatedUsersBackfillProgressMessage } from '../types/live-events.types.js';
import { SnapshotTopicConsumer } from './snapshot-topic-consumer.js';

@Injectable()
export class OutdatedUsersBackfillProgressConsumerService extends SnapshotTopicConsumer<OutdatedUsersBackfillProgressMessage> {
  constructor(private readonly liveEventsGateway: LiveEventsGateway) {
    super({ topic: 'outdated_users_backfill_progress', groupSuffix: 'outdated-users-backfill-progress' });
  }

  protected emitSnapshot(snapshot: OutdatedUsersBackfillProgressMessage): void {
    this.liveEventsGateway.emitOutdatedUsersBackfillProgress(snapshot);
  }
}
