import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Kafka, logLevel, Partitioners, type Producer } from 'kafkajs';

/**
 * Publishes JSON messages without a key (as the .NET KafkaMessagingService did) to the Kafka of KAFKA_BOOTSTRAP_SERVERS.
 * The producer connects on the first message, so the server starts without Kafka.
 */
@Injectable()
export class KafkaMessagingService implements OnModuleDestroy {
  private readonly logger = new Logger(KafkaMessagingService.name);
  private readonly bootstrapServers =
    process.env.KAFKA_BOOTSTRAP_SERVERS ?? 'localhost:9094';
  private readonly producer: Producer;
  private connecting: Promise<void> | null = null;

  constructor() {
    const kafka = new Kafka({
      clientId: 'spect-mcp',
      brokers: this.bootstrapServers
        .split(',')
        .map((broker) => broker.trim())
        .filter((broker) => broker.length > 0),
      connectionTimeout: 5_000,
      retry: { retries: 3 },
      logLevel: logLevel.WARN,
    });
    this.producer = kafka.producer({
      createPartitioner: Partitioners.DefaultPartitioner,
    });
    this.logger.log(`Kafka producer configured for ${this.bootstrapServers}`);
  }

  /** True when Kafka accepted the message; false (and logged) when it could not be delivered. */
  async publish(topic: string, message: unknown): Promise<boolean> {
    try {
      const value = JSON.stringify(message);
      await this.connect();
      await this.producer.send({ topic, messages: [{ value }] });
      return true;
    } catch (error) {
      this.connecting = null;
      this.logger.error(
        `Failed to publish message to Kafka topic ${topic}`,
        error instanceof Error ? error.stack : String(error),
      );
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.connecting) {
      await this.producer.disconnect().catch(() => undefined);
    }
  }

  private connect(): Promise<void> {
    this.connecting ??= this.producer.connect();
    return this.connecting;
  }
}
