import { randomUUID } from 'node:crypto';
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

  private readonly requiredOffsets = new Map<number, bigint>();
  private caughtUp = false;
  private readonly latestBeforeCatchUp = new Map<string, ContainerMetricsMessage>();

  constructor(
    private readonly liveEventsGateway: LiveEventsGateway,
    private readonly kafkaClient: KafkaClientService,
  ) {
    this.consumer = kafkaClient.createConsumer({
      groupId: kafkaClient.groupId(`container-metrics-${randomUUID()}`),
      topics: [this.topic],
      fromBeginning: true,
      // Runs again when the consumer is restarted from scratch, so it catches up with the topic again.
      beforeRun: () => this.prepareCatchUp(),
      eachMessage: ({ partition, message }) => this.handleMessage(partition, message),
    });
  }

  onModuleInit(): void {
    void this.consumer.start();
  }

  private async prepareCatchUp(): Promise<void> {
    const lastOffsets = await this.kafkaClient.fetchLastOffsets(this.topic);
    this.requiredOffsets.clear();
    this.latestBeforeCatchUp.clear();
    for (const [partition, offset] of lastOffsets) {
      this.requiredOffsets.set(partition, offset);
    }
    this.caughtUp = this.requiredOffsets.size === 0;
    if (this.caughtUp) {
      this.logger.log(`📡 ${this.topic} snapshot is up to date (empty topic)`);
    }
  }

  private handleMessage(partition: number, message: KafkaMessage): void {
    const metrics = this.parseMetrics(message);
    if (!metrics) return;

    const key = `${metrics.serviceName}/${metrics.replicaIndex}`;

    if (!this.caughtUp) {
      const existing = this.latestBeforeCatchUp.get(key);
      if (!existing || metrics.collectedAt >= existing.collectedAt) {
        this.latestBeforeCatchUp.set(key, metrics);
      }

      const required = this.requiredOffsets.get(partition);
      if (required !== undefined && BigInt(message.offset) >= required) {
        this.requiredOffsets.delete(partition);
      }

      if (this.requiredOffsets.size === 0) {
        this.caughtUp = true;
        for (const entry of this.latestBeforeCatchUp.values()) {
          this.liveEventsGateway.emitContainerMetrics(entry);
        }
        this.latestBeforeCatchUp.clear();
        this.logger.log(`📡 ${this.topic} snapshot is up to date`);
      }
      return;
    }

    this.liveEventsGateway.emitContainerMetrics(metrics);
  }

  private parseMetrics(message: KafkaMessage): ContainerMetricsMessage | null {
    const metrics = parseJsonMessage<ContainerMetricsMessage>(message);
    if (!metrics) {
      this.logger.warn(
        `⚠️ Ignoring malformed container-metrics message at offset ${message.offset}`,
      );
    }
    return metrics;
  }
}
