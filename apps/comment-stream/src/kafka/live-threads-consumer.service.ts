import { Injectable } from '@nestjs/common';
import { KafkaClientService } from '@ehog90/spect-kafka';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { LiveThreadsMessage } from '../types/live-events.types.js';
import { SnapshotTopicConsumer } from './snapshot-topic-consumer.js';

@Injectable()
export class LiveThreadsConsumerService extends SnapshotTopicConsumer<LiveThreadsMessage> {
  constructor(
    private readonly liveEventsGateway: LiveEventsGateway,
    kafkaClient: KafkaClientService,
  ) {
    super({ topic: 'live_threads', groupSuffix: 'live-threads' }, kafkaClient);
  }

  protected emitSnapshot(snapshot: LiveThreadsMessage): void {
    this.liveEventsGateway.emitLiveThreads(snapshot);
  }
}
