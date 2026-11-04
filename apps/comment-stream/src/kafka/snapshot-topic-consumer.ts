import { randomUUID } from 'node:crypto';
import {
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Kafka, logLevel, type Consumer, type KafkaMessage } from 'kafkajs';

const DEFAULT_BROKERS = ['localhost:9094'];
const DEFAULT_CONSUMER_GROUP_ID = 'spect-comment-stream';
const RETRY_DELAY_MS = 2000;

export type SnapshotTopicOptions = {
  topic: string;
  groupSuffix: string;
};

// Base for topics whose messages are full snapshots, so only the latest one matters.
export abstract class SnapshotTopicConsumer<T extends { updatedAt: string }>
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(this.constructor.name);
  private readonly kafka: Kafka;
  private readonly consumer: Consumer;
  private shuttingDown = false;
  private connected = false;

  // The current snapshot is only known once every partition has been read up to its high watermark.
  // Until then, messages are held back so clients never receive a stale snapshot.
  private readonly requiredOffsets = new Map<number, bigint>();
  private caughtUp = false;
  private latestBeforeCatchUp: T | null = null;

  protected constructor(private readonly options: SnapshotTopicOptions) {
    this.kafka = new Kafka({
      clientId: 'spect-comment-stream',
      brokers: this.getBrokers(),
      logLevel: logLevel.NOTHING,
    });
    // A new group per process start makes the consumer read from the beginning of the topic.
    // A committed offset would skip the latest snapshot, which may be the only one the producer ever sends.
    const baseGroupId =
      process.env.KAFKA_CONSUMER_GROUP_ID || DEFAULT_CONSUMER_GROUP_ID;
    this.consumer = this.kafka.consumer({
      groupId: `${baseGroupId}-${options.groupSuffix}-${randomUUID()}`,
    });
  }

  protected abstract emitSnapshot(snapshot: T): void;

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

  private async start(): Promise<void> {
    const { topic } = this.options;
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
          `⚠️ Consumer for ${topic} failed, retrying in ${RETRY_DELAY_MS}ms: ${error instanceof Error ? error.message : String(error)}`,
        );
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }

  private async prepareCatchUp(): Promise<void> {
    const admin = this.kafka.admin();
    await admin.connect();
    try {
      const offsets = await admin.fetchTopicOffsets(this.options.topic);
      this.requiredOffsets.clear();
      this.latestBeforeCatchUp = null;
      for (const { partition, low, high } of offsets) {
        if (BigInt(high) > BigInt(low)) {
          this.requiredOffsets.set(partition, BigInt(high) - 1n);
        }
      }
      this.caughtUp = this.requiredOffsets.size === 0;
    } finally {
      await admin.disconnect();
    }
  }

  private handleMessage(partition: number, message: KafkaMessage): void {
    const snapshot = this.parseSnapshot(message);

    if (!this.caughtUp) {
      if (snapshot && this.isNewerThanLatestBeforeCatchUp(snapshot)) {
        this.latestBeforeCatchUp = snapshot;
      }

      const required = this.requiredOffsets.get(partition);
      if (required !== undefined && BigInt(message.offset) >= required) {
        this.requiredOffsets.delete(partition);
      }

      if (this.requiredOffsets.size === 0) {
        this.caughtUp = true;
        if (this.latestBeforeCatchUp) {
          this.emitSnapshot(this.latestBeforeCatchUp);
        }
        this.latestBeforeCatchUp = null;
        this.logger.log(`📡 ${this.options.topic} snapshot is up to date`);
      }
      return;
    }

    if (snapshot) {
      this.emitSnapshot(snapshot);
    }
  }

  private parseSnapshot(message: KafkaMessage): T | null {
    try {
      return JSON.parse(message.value?.toString() ?? '') as T;
    } catch {
      this.logger.warn(
        `⚠️ Ignoring malformed ${this.options.topic} message at offset ${message.offset}`,
      );
      return null;
    }
  }

  private isNewerThanLatestBeforeCatchUp(snapshot: T): boolean {
    if (!this.latestBeforeCatchUp) return true;
    return (
      Date.parse(snapshot.updatedAt) >=
      Date.parse(this.latestBeforeCatchUp.updatedAt)
    );
  }
}
