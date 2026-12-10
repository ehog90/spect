import { Injectable } from '@nestjs/common';
import { KafkaClientService } from '@ehog90/spect-kafka';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { BackfillProgressMessage } from '../types/live-events.types.js';
import { SnapshotTopicConsumer } from './snapshot-topic-consumer.js';

@Injectable()
export class BackfillProgressConsumerService extends SnapshotTopicConsumer<BackfillProgressMessage> {
  constructor(
    private readonly liveEventsGateway: LiveEventsGateway,
    kafkaClient: KafkaClientService,
  ) {
    super({ topic: 'backfill_progress', groupSuffix: 'backfill-progress' }, kafkaClient);
  }

  protected emitSnapshot(snapshot: BackfillProgressMessage): void {
    this.liveEventsGateway.emitBackfillProgress(snapshot);
  }
}
