import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Consumer, Kafka, logCreator, logLevel, Producer } from 'kafkajs';

// kafkajs logs these at ERROR level, but it recovers from them by rejoining the group.
const SELF_HEALING_GROUP_ERRORS = new Set([
  'The group is rebalancing, so a rejoin is needed', // REBALANCE_IN_PROGRESS
  'The coordinator is not aware of this member', // UNKNOWN_MEMBER_ID
  'Specified group generation id is not valid', // ILLEGAL_GENERATION
  'This is not the correct coordinator for this group', // NOT_COORDINATOR_FOR_GROUP
]);

const kafkaLogCreator: logCreator = () => {
  const logger = new Logger('kafkajs');
  return ({ level, log }) => {
    const text = log.error ? `${log.message}: ${log.error}` : log.message;

    if (level === logLevel.ERROR && SELF_HEALING_GROUP_ERRORS.has(log.error)) {
      logger.warn(`${text} (rejoining group)`);
      return;
    }

    switch (level) {
      case logLevel.ERROR:
        logger.error(text);
        break;
      case logLevel.WARN:
        logger.warn(text);
        break;
      case logLevel.INFO:
        logger.log(text);
        break;
      case logLevel.DEBUG:
        logger.debug(text);
        break;
    }
  };
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type KafkaConsumerOptions<T> = {
  topic: string;
  // Appended to KAFKA_CONSUMER_GROUP_ID. Every consumer needs a distinct group (see startConsumer).
  groupIdSuffix?: string;
  onMessage: (payload: T) => Promise<void> | void;
};

@Injectable()
export class KafkaService implements OnApplicationShutdown {
  private readonly logger = new Logger(KafkaService.name);
  private readonly brokers = (
    process.env.KAFKA_BROKERS ?? 'localhost:9094'
  ).split(',');
  private readonly baseGroupId =
    process.env.KAFKA_CONSUMER_GROUP_ID ?? 'spect-user-worker';
  private readonly kafka = new Kafka({
    clientId: 'spect-user-worker',
    brokers: this.brokers,
    logCreator: kafkaLogCreator,
  });
  private readonly consumers = new Map<string, Consumer>();
  private readonly producers: Producer[] = [];

  /**
   * Connects a JSON consumer on its own consumer group and starts it.
   * Consumers must not share a group while subscribing to different topics:
   * the group leader only assigns partitions for the topics it subscribed to,
   * so the other consumer would never receive any partitions.
   */
  public async startConsumer<T>({
    topic,
    groupIdSuffix,
    onMessage,
  }: KafkaConsumerOptions<T>): Promise<void> {
    const groupId = groupIdSuffix
      ? `${this.baseGroupId}-${groupIdSuffix}`
      : this.baseGroupId;
    if (this.consumers.has(groupId)) {
      throw new Error(
        `Kafka consumer group "${groupId}" is already used by another consumer in this process`,
      );
    }

    const consumer = this.kafka.consumer({
      groupId,
      // kafkajs only restarts a crashed consumer for retriable errors by default.
      retry: { restartOnFailure: async () => true },
    });
    this.consumers.set(groupId, consumer);
    this.registerConsumerEvents(consumer, topic);

    await this.connectWithRetry(() => consumer.connect(), 'consumer');
    await consumer.subscribe({ topic, fromBeginning: false });
    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        if (!message.value) {
          return;
        }

        try {
          await onMessage(JSON.parse(message.value.toString()));
        } catch (error) {
          // Skip the bad payload instead of letting it crash the consumer.
          this.logger.error(
            `Skipping message ${topic}[${partition}]@${message.offset}: ${error}`,
          );
        }
      },
    });
    this.logger.log(`Consumer started: topic=${topic}, group=${groupId}`);
  }

  public async createProducer(): Promise<Producer> {
    const producer = this.kafka.producer();
    this.producers.push(producer);
    await this.connectWithRetry(() => producer.connect(), 'producer');
    return producer;
  }

  public async onApplicationShutdown(): Promise<void> {
    await Promise.all([
      ...[...this.consumers.values()].map((consumer) => consumer.disconnect()),
      ...this.producers.map((producer) => producer.disconnect()),
    ]);
  }

  private registerConsumerEvents(consumer: Consumer, topic: string) {
    consumer.on(consumer.events.GROUP_JOIN, ({ payload }) => {
      const partitions = payload.memberAssignment[topic] ?? [];
      const message = `Joined group ${payload.groupId} as ${payload.memberId} (leader: ${payload.isLeader}, ${payload.duration}ms): ${topic} partitions [${partitions.join(',')}]`;
      if (partitions.length) {
        this.logger.log(message);
      } else {
        this.logger.warn(`${message} - no partitions assigned`);
      }
    });
    consumer.on(consumer.events.REBALANCING, ({ payload }) => {
      this.logger.warn(
        `Group ${payload.groupId} is rebalancing (member ${payload.memberId})`,
      );
    });
    consumer.on(consumer.events.CRASH, ({ payload }) => {
      this.logger.error(
        `Consumer crashed: ${payload.error.message} (restart: ${payload.restart})`,
      );
    });
  }

  // Kafka may not be ready yet (e.g. broker still starting up) when a service connects.
  private async connectWithRetry(
    connect: () => Promise<void>,
    kind: 'consumer' | 'producer',
    retryDelayMs = 2000,
  ): Promise<void> {
    try {
      await connect();
      this.logger.log(`Kafka ${kind} connected: ${this.brokers.join(',')}`);
    } catch (error) {
      this.logger.error(
        `Failed to connect kafka ${kind}: ${error}. Retrying in ${retryDelayMs}ms`,
      );
      await wait(retryDelayMs);
      await this.connectWithRetry(connect, kind, retryDelayMs);
    }
  }
}
