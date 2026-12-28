import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  KafkaClientService,
  parseJsonMessage,
  type ResilientConsumer,
} from '@ehog90/spect-kafka';
import type { KafkaMessage } from 'kafkajs';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { ContainerMetricsMessage } from '../types/live-events.types.js';

const DEFAULT_TOPIC = 'spect-container-metrics';

// The consumer reconnects and restarts on its own; KafkaClientService stops it on shutdown.
@Injectable()
export class ContainerMetricsConsumerService implements OnModuleInit {
  private readonly logger = new Logger(ContainerMetricsConsumerService.name);
  private readonly topic = process.env.KAFKA_METRICS_TOPIC || DEFAULT_TOPIC;
  private readonly consumer: ResilientConsumer;

  constructor(
    private readonly liveEventsGateway: LiveEventsGateway,
    kafkaClient: KafkaClientService,
  ) {
    // Offsets are never committed, so nothing published before the (re)start is read back.
    this.consumer = kafkaClient.createConsumer({
      groupId: kafkaClient.groupId('container-metrics'),
      topics: [this.topic],
      fromBeginning: false,
      autoCommit: false,
      eachMessage: ({ message }) => this.handleMessage(message),
    });
  }

  onModuleInit(): void {
    void this.consumer.start();
  }

  private handleMessage(message: KafkaMessage): void {
    const metrics = parseJsonMessage<ContainerMetricsMessage>(message);
    if (!metrics) {
      this.logger.warn(
        `⚠️ Ignoring malformed container-metrics message at offset ${message.offset}`,
      );
      return;
    }
    this.liveEventsGateway.emitContainerMetrics(metrics);
  }
}
