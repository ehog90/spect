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
export abstract class SnapshotTopicConsumer<T> implements OnModuleInit {
  private readonly logger = new Logger(this.constructor.name);
  private readonly consumer: ResilientConsumer;

  protected constructor(
    private readonly options: SnapshotTopicOptions,
    kafkaClient: KafkaClientService,
  ) {
    // Offsets are never committed, so nothing published before the (re)start is read back.
    // The gateway keeps the last snapshot in memory for clients that connect later.
    this.consumer = kafkaClient.createConsumer({
      groupId: kafkaClient.groupId(options.groupSuffix),
      topics: [options.topic],
      fromBeginning: false,
      autoCommit: false,
      eachMessage: ({ message }) => this.handleMessage(message),
    });
  }

  protected abstract emitSnapshot(snapshot: T): void;

  onModuleInit(): void {
    void this.consumer.start();
  }

  private handleMessage(message: KafkaMessage): void {
    const snapshot = parseJsonMessage<T>(message);
    if (!snapshot) {
      this.logger.warn(
        `⚠️ Ignoring malformed ${this.options.topic} message at offset ${message.offset}`,
      );
      return;
    }
    this.emitSnapshot(snapshot);
  }
}
