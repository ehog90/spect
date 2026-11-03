import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Kafka, logLevel, type Consumer, type KafkaMessage } from 'kafkajs';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { LiveThreadsMessage } from '../types/live-events.types.js';

const TOPIC = 'live_threads';
const DEFAULT_BROKERS = ['localhost:9094'];
const DEFAULT_CONSUMER_GROUP_ID = 'spect-comment-stream';
const RETRY_DELAY_MS = 2000;

@Injectable()
export class LiveThreadsConsumerService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(LiveThreadsConsumerService.name);
  private readonly kafka: Kafka;
  private readonly consumer: Consumer;
  private shuttingDown = false;
  private connected = false;

  // The current snapshot is only known once every partition has been read up to its high watermark.
  // Until then, messages are held back so clients never receive a stale snapshot.
  private readonly requiredOffsets = new Map<number, bigint>();
  private caughtUp = false;
  private latestBeforeCatchUp: LiveThreadsMessage | null = null;

  constructor(private readonly liveEventsGateway: LiveEventsGateway) {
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
      groupId: `${baseGroupId}-live-threads-${randomUUID()}`,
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

  private async start(): Promise<void> {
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
        await this.consumer.subscribe({ topics: [TOPIC], fromBeginning: true });
        await this.consumer.run({
          eachMessage: async ({ partition, message }) => {
            this.handleMessage(partition, message);
          },
        });
        return;
      } catch (error) {
        if (this.shuttingDown) return;
        this.logger.warn(
          `Live threads consumer failed, retrying in ${RETRY_DELAY_MS}ms: ${error instanceof Error ? error.message : String(error)}`,
        );
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }

  private async prepareCatchUp(): Promise<void> {
    const admin = this.kafka.admin();
    await admin.connect();
    try {
      const offsets = await admin.fetchTopicOffsets(TOPIC);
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
          this.liveEventsGateway.emitLiveThreads(this.latestBeforeCatchUp);
        }
        this.latestBeforeCatchUp = null;
        this.logger.log('📡 Live threads snapshot is up to date');
      }
      return;
    }

    if (snapshot) {
      this.liveEventsGateway.emitLiveThreads(snapshot);
    }
  }

  private parseSnapshot(message: KafkaMessage): LiveThreadsMessage | null {
    try {
      return JSON.parse(message.value?.toString() ?? '') as LiveThreadsMessage;
    } catch {
      this.logger.warn(
        `Ignoring malformed live_threads message at offset ${message.offset}`,
      );
      return null;
    }
  }

  private isNewerThanLatestBeforeCatchUp(
    snapshot: LiveThreadsMessage,
  ): boolean {
    if (!this.latestBeforeCatchUp) return true;
    return (
      Date.parse(snapshot.updatedAt) >=
      Date.parse(this.latestBeforeCatchUp.updatedAt)
    );
  }
}
