import { Injectable } from '@nestjs/common';
import { KafkaClientService } from '@ehog90/spect-kafka';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { OutdatedUsersBackfillProgressMessage } from '../types/live-events.types.js';
import { SnapshotTopicConsumer } from './snapshot-topic-consumer.js';

@Injectable()
export class OutdatedUsersBackfillProgressConsumerService extends SnapshotTopicConsumer<OutdatedUsersBackfillProgressMessage> {
  constructor(
    private readonly liveEventsGateway: LiveEventsGateway,
    kafkaClient: KafkaClientService,
  ) {
    super({ topic: 'outdated_users_backfill_progress', groupSuffix: 'outdated-users-backfill-progress' }, kafkaClient);
  }

  protected emitSnapshot(snapshot: OutdatedUsersBackfillProgressMessage): void {
    this.liveEventsGateway.emitOutdatedUsersBackfillProgress(snapshot);
  }
}
