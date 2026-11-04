import { Injectable } from '@nestjs/common';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { BackfillProgressMessage } from '../types/live-events.types.js';
import { SnapshotTopicConsumer } from './snapshot-topic-consumer.js';

@Injectable()
export class BackfillProgressConsumerService extends SnapshotTopicConsumer<BackfillProgressMessage> {
  constructor(private readonly liveEventsGateway: LiveEventsGateway) {
    super({ topic: 'backfill_progress', groupSuffix: 'backfill-progress' });
  }

  protected emitSnapshot(snapshot: BackfillProgressMessage): void {
    this.liveEventsGateway.emitBackfillProgress(snapshot);
  }
}
