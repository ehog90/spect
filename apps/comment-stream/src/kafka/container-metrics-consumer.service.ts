import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Kafka, logLevel, type Consumer, type KafkaMessage } from 'kafkajs';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { ContainerMetricsMessage } from '../types/live-events.types.js';

const DEFAULT_TOPIC = 'spect-container-metrics';
const DEFAULT_BROKERS = ['localhost:9094'];
const DEFAULT_CONSUMER_GROUP_ID = 'spect-comment-stream';
const RETRY_DELAY_MS = 2000;

@Injectable()
export class ContainerMetricsConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ContainerMetricsConsumerService.name);
  private readonly kafka: Kafka;
  private readonly consumer: Consumer;
  private shuttingDown = false;
  private connected = false;

  private readonly requiredOffsets = new Map<number, bigint>();
  private caughtUp = false;
  private readonly latestBeforeCatchUp = new Map<string, ContainerMetricsMessage>();

  constructor(private readonly liveEventsGateway: LiveEventsGateway) {
    this.kafka = new Kafka({
      clientId: 'spect-comment-stream',
      brokers: this.getBrokers(),
      logLevel: logLevel.NOTHING,
    });
    const baseGroupId = process.env.KAFKA_CONSUMER_GROUP_ID || DEFAULT_CONSUMER_GROUP_ID;
    this.consumer = this.kafka.consumer({
      groupId: `${baseGroupId}-container-metrics-${randomUUID()}`,
    });
  }

  onModuleInit(): void {
    void this.start();
  }

  async onModuleDestroy(): Promise<void> {
    this.shuttingDown = true;
    if (this.connected) {
      await this.consumer.disconnect();
    }
  }

  private getBrokers(): string[] {
    const configuredBrokers = process.env.KAFKA_BROKERS?.split(',')
      .map((broker) => broker.trim())
      .filter(Boolean);
    return configuredBrokers?.length ? configuredBrokers : DEFAULT_BROKERS;
  }

  private getTopic(): string {
    return process.env.KAFKA_METRICS_TOPIC || DEFAULT_TOPIC;
  }

  private async start(): Promise<void> {
    const topic = this.getTopic();
    while (!this.shuttingDown) {
      try {
        if (!this.connected) {
          await this.consumer.connect();
          this.connected = true;
          if (this.shuttingDown) {
            await this.consumer.disconnect();
            return;
          }
        }

        await this.prepareCatchUp();
        await this.consumer.subscribe({ topics: [topic], fromBeginning: true });
        await this.consumer.run({
          eachMessage: async ({ partition, message }) => {
            this.handleMessage(partition, message);
          },
        });
        return;
      } catch (error) {
        if (this.shuttingDown) return;
        this.logger.warn(
          `⚠️ Container metrics consumer failed, retrying in ${RETRY_DELAY_MS}ms: ${error instanceof Error ? error.message : String(error)}`,
        );
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }

  private async prepareCatchUp(): Promise<void> {
    const topic = this.getTopic();
    const admin = this.kafka.admin();
    await admin.connect();
    try {
      const offsets = await admin.fetchTopicOffsets(topic);
      this.requiredOffsets.clear();
      this.latestBeforeCatchUp.clear();
      for (const { partition, low, high } of offsets) {
        if (BigInt(high) > BigInt(low)) {
          this.requiredOffsets.set(partition, BigInt(high) - 1n);
        }
      }
      this.caughtUp = this.requiredOffsets.size === 0;
      if (this.caughtUp) {
        this.logger.log(`📡 ${topic} snapshot is up to date (empty topic)`);
      }
    } finally {
      await admin.disconnect();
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
        this.logger.log(`📡 ${this.getTopic()} snapshot is up to date`);
      }
      return;
    }

    this.liveEventsGateway.emitContainerMetrics(metrics);
  }

  private parseMetrics(message: KafkaMessage): ContainerMetricsMessage | null {
    try {
      return JSON.parse(message.value?.toString() ?? '') as ContainerMetricsMessage;
    } catch {
      this.logger.warn(
        `⚠️ Ignoring malformed container-metrics message at offset ${message.offset}`,
      );
      return null;
    }
  }
}
