import { Injectable } from '@nestjs/common';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { LiveThreadsMessage } from '../types/live-events.types.js';
import { SnapshotTopicConsumer } from './snapshot-topic-consumer.js';

@Injectable()
export class LiveThreadsConsumerService extends SnapshotTopicConsumer<LiveThreadsMessage> {
  constructor(private readonly liveEventsGateway: LiveEventsGateway) {
    super({ topic: 'live_threads', groupSuffix: 'live-threads' });
  }

  protected emitSnapshot(snapshot: LiveThreadsMessage): void {
    this.liveEventsGateway.emitLiveThreads(snapshot);
  }
}
