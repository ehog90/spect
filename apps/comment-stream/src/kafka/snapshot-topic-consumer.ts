import { randomUUID } from 'node:crypto';
import { Logger, OnModuleInit } from '@nestjs/common';
import {
  KafkaClientService,
  parseJsonMessage,
  type ResilientConsumer,
} from '@ehog90/spect-kafka';
import type { KafkaMessage } from 'kafkajs';

export type SnapshotTopicOptions = {
  topic: string;
  groupSuffix: string;
};

// Base for topics whose messages are full snapshots, so only the latest one matters.
// The consumer reconnects and restarts on its own; KafkaClientService stops it on shutdown.
export abstract class SnapshotTopicConsumer<T extends { updatedAt: string }>
  implements OnModuleInit
{
  private readonly logger = new Logger(this.constructor.name);
  private readonly consumer: ResilientConsumer;

  // The current snapshot is only known once every partition has been read up to its high watermark.
  // Until then, messages are held back so clients never receive a stale snapshot.
  private readonly requiredOffsets = new Map<number, bigint>();
  private caughtUp = false;
  private latestBeforeCatchUp: T | null = null;

  protected constructor(
    private readonly options: SnapshotTopicOptions,
    private readonly kafkaClient: KafkaClientService,
  ) {
    // A new group per process start makes the consumer read from the beginning of the topic.
    // A committed offset would skip the latest snapshot, which may be the only one the producer ever sends.
    this.consumer = kafkaClient.createConsumer({
      groupId: kafkaClient.groupId(`${options.groupSuffix}-${randomUUID()}`),
      topics: [options.topic],
      fromBeginning: true,
      // Runs again when the consumer is restarted from scratch, so it catches up with the topic again.
      beforeRun: () => this.prepareCatchUp(),
      eachMessage: ({ partition, message }) =>
        this.handleMessage(partition, message),
    });
  }

  protected abstract emitSnapshot(snapshot: T): void;

  onModuleInit(): void {
    void this.consumer.start();
  }

  private async prepareCatchUp(): Promise<void> {
    const lastOffsets = await this.kafkaClient.fetchLastOffsets(
      this.options.topic,
    );
    this.requiredOffsets.clear();
    for (const [partition, offset] of lastOffsets) {
      this.requiredOffsets.set(partition, offset);
    }
    this.latestBeforeCatchUp = null;
    this.caughtUp = this.requiredOffsets.size === 0;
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
    const snapshot = parseJsonMessage<T>(message);
    if (!snapshot) {
      this.logger.warn(
        `⚠️ Ignoring malformed ${this.options.topic} message at offset ${message.offset}`,
      );
    }
    return snapshot;
  }

  private isNewerThanLatestBeforeCatchUp(snapshot: T): boolean {
    if (!this.latestBeforeCatchUp) return true;
    return (
      Date.parse(snapshot.updatedAt) >=
      Date.parse(this.latestBeforeCatchUp.updatedAt)
    );
  }
}
