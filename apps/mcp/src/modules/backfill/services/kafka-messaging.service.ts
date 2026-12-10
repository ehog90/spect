import {
  KafkaClientService,
  type ResilientProducer,
} from '@ehog90/spect-kafka';
import { Injectable, Logger } from '@nestjs/common';

// A tool call should fail fast rather than hang while Kafka is unreachable.
const CONNECT_TIMEOUT_MS = 5_000;

/**
 * Publishes JSON messages without a key (as the .NET KafkaMessagingService did) to the Kafka of
 * KAFKA_BOOTSTRAP_SERVERS. The producer connects on the first message, so the server starts without Kafka; once
 * connecting has started it keeps retrying in the background, and reconnects on its own after a disconnect.
 */
@Injectable()
export class KafkaMessagingService {
  private readonly logger = new Logger(KafkaMessagingService.name);
  private readonly producer: ResilientProducer;

  constructor(kafkaClient: KafkaClientService) {
    this.producer = kafkaClient.createProducer({
      name: 'mcp',
      connectTimeoutMs: CONNECT_TIMEOUT_MS,
    });
  }

  /** True when Kafka accepted the message; false (and logged) when it could not be delivered. */
  async publish(topic: string, message: unknown): Promise<boolean> {
    try {
      await this.producer.sendJson(topic, message);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to publish message to Kafka topic ${topic}`,
        error instanceof Error ? error.stack : String(error),
      );
      return false;
    }
  }
}
