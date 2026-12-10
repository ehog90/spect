import {
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Kafka, Partitioners, type Admin, type ProducerConfig } from 'kafkajs';

import {
  ResilientConsumer,
  type ConsumerStatus,
  type ResilientConsumerOptions,
} from '../clients/resilient-consumer';
import {
  ResilientProducer,
  type ResilientProducerOptions,
} from '../clients/resilient-producer';
import { brokersFromEnv } from '../utils/brokers';
import { logLevelFromEnv, nestLogCreator } from '../utils/log-creator';
import { SPECT_KAFKA_OPTIONS, type SpectKafkaOptions } from '../types/options';

export type CreateProducerOptions = ResilientProducerOptions & {
  /** kafkajs producer settings; the partitioner defaults to the Java-compatible DefaultPartitioner. */
  producerConfig?: ProducerConfig;
};

export type KafkaHealth = {
  healthy: boolean;
  producers: { name: string; connected: boolean }[];
  consumers: { groupId: string; status: ConsumerStatus }[];
};

/**
 * The app's Kafka client. Producers and consumers made here reconnect on their own and are closed on shutdown:
 * consumers first, so nothing is consumed that could no longer be published, then producers.
 */
@Injectable()
export class KafkaClientService implements OnApplicationShutdown {
  public readonly kafka: Kafka;
  public readonly brokers: string[];
  private readonly logger = new Logger(KafkaClientService.name);
  private readonly baseGroupId: string;
  private readonly producers = new Map<ResilientProducer, string>();
  private readonly consumers = new Map<string, ResilientConsumer>();

  constructor(@Inject(SPECT_KAFKA_OPTIONS) options: SpectKafkaOptions) {
    this.brokers = options.brokers ?? brokersFromEnv();
    this.baseGroupId =
      process.env.KAFKA_CONSUMER_GROUP_ID ||
      options.defaultGroupId ||
      options.clientId;
    this.kafka =
      options.kafka ??
      new Kafka({
        clientId: options.clientId,
        brokers: this.brokers,
        connectionTimeout: 3_000,
        // ~40s of retries per request, so a broker restart does not fail sends and fetches.
        retry: { initialRetryTime: 300, retries: 8, maxRetryTime: 10_000 },
        logLevel: logLevelFromEnv(),
        logCreator: nestLogCreator,
        ...options.kafkaConfig,
      });
    this.logger.log(
      `Kafka client ${options.clientId}: ${this.brokers.join(',')}`,
    );
  }

  /** KAFKA_CONSUMER_GROUP_ID (or the configured default), with `-suffix` when given. */
  public groupId(suffix?: string): string {
    return suffix ? `${this.baseGroupId}-${suffix}` : this.baseGroupId;
  }

  public createProducer(
    options: CreateProducerOptions = {},
  ): ResilientProducer {
    const { producerConfig, ...producerOptions } = options;
    const producer = new ResilientProducer(
      () =>
        this.kafka.producer({
          createPartitioner: Partitioners.DefaultPartitioner,
          ...producerConfig,
        }),
      producerOptions,
    );
    this.producers.set(producer, options.name ?? 'default');
    return producer;
  }

  /**
   * A consumer on its own group. Consumers in one process must not share a group while subscribing to different
   * topics: the group leader only assigns the topics it subscribed to, so the other one would get no partitions.
   */
  public createConsumer(options: ResilientConsumerOptions): ResilientConsumer {
    if (this.consumers.has(options.groupId)) {
      throw new Error(
        `Kafka consumer group "${options.groupId}" is already used by another consumer in this process`,
      );
    }
    const consumer = new ResilientConsumer(
      (config) => this.kafka.consumer(config),
      options,
    );
    this.consumers.set(options.groupId, consumer);
    return consumer;
  }

  /** Runs `action` with a connected admin client, disconnecting afterwards. */
  public async withAdmin<T>(action: (admin: Admin) => Promise<T>): Promise<T> {
    const admin = this.kafka.admin();
    await admin.connect();
    try {
      return await action(admin);
    } finally {
      await admin.disconnect().catch(() => undefined);
    }
  }

  /** The offset of the last message per non-empty partition (high watermark - 1). Empty when the topic is empty. */
  public fetchLastOffsets(topic: string): Promise<Map<number, bigint>> {
    return this.withAdmin(async (admin) => {
      const offsets = await admin.fetchTopicOffsets(topic);
      const last = new Map<number, bigint>();
      for (const { partition, low, high } of offsets) {
        if (BigInt(high) > BigInt(low)) {
          last.set(partition, BigInt(high) - 1n);
        }
      }
      return last;
    });
  }

  public health(): KafkaHealth {
    const producers = [...this.producers].map(([producer, name]) => ({
      name,
      connected: producer.isConnected,
    }));
    const consumers = [...this.consumers.values()].map((consumer) => ({
      groupId: consumer.groupId,
      status: consumer.status,
    }));
    return {
      healthy:
        producers.every((producer) => producer.connected) &&
        consumers.every((consumer) => consumer.status === 'running'),
      producers,
      consumers,
    };
  }

  public async onApplicationShutdown(): Promise<void> {
    await Promise.all([...this.consumers.values()].map((c) => c.stop()));
    await Promise.all([...this.producers.keys()].map((p) => p.disconnect()));
  }
}
