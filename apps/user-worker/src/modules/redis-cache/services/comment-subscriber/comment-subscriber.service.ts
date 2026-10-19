import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';
import { Consumer, Kafka, logCreator, logLevel } from 'kafkajs';

import { DisqusComment } from '../../entities/shared/comment';
import { CommentEvent } from '../../events/comment.event';

const COMMENTS_RAW_TOPIC = 'comments_raw';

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

@Injectable()
export class CommentSubscriberService
  implements OnModuleInit, OnApplicationShutdown
{
  // #region Properties (3)

  private readonly logger = new Logger(CommentSubscriberService.name);
  private readonly brokers = (
    process.env.KAFKA_BROKERS ?? 'localhost:9094'
  ).split(',');
  private readonly groupId =
    process.env.KAFKA_CONSUMER_GROUP_ID ?? 'spect-user-worker';
  private consumer: Consumer;

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(private readonly eventBus: EventBus) {}

  public async onModuleInit(): Promise<void> {
    await this.setupKafka();
  }

  private async setupKafka() {
    const kafka = new Kafka({
      clientId: 'spect-user-worker',
      brokers: this.brokers,
      logCreator: kafkaLogCreator,
    });

    this.consumer = kafka.consumer({
      groupId: this.groupId,
      // kafkajs only restarts a crashed consumer for retriable errors by default.
      retry: { restartOnFailure: async () => true },
    });
    this.registerConsumerEvents();
    await this.connectWithRetry();

    await this.consumer.subscribe({
      topic: COMMENTS_RAW_TOPIC,
      fromBeginning: false,
    });

    await this.consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        if (!message.value) {
          return;
        }

        try {
          this.onCommentReceived(JSON.parse(message.value.toString()));
        } catch (error) {
          // Skip the bad payload instead of letting it crash the consumer.
          this.logger.error(
            `Skipping message ${topic}[${partition}]@${message.offset}: ${error}`,
          );
        }
      },
    });
  }

  private registerConsumerEvents() {
    this.consumer.on(this.consumer.events.GROUP_JOIN, ({ payload }) => {
      this.logger.log(
        `Joined group ${payload.groupId} as ${payload.memberId} (leader: ${payload.isLeader}, ${payload.duration}ms)`,
      );
    });
    this.consumer.on(this.consumer.events.REBALANCING, ({ payload }) => {
      this.logger.warn(
        `Group ${payload.groupId} is rebalancing (member ${payload.memberId})`,
      );
    });
    this.consumer.on(this.consumer.events.CRASH, ({ payload }) => {
      this.logger.error(
        `Consumer crashed: ${payload.error.message} (restart: ${payload.restart})`,
      );
    });
  }

  // Kafka may not be ready yet (e.g. broker still starting up) when this service connects.
  private async connectWithRetry(retryDelayMs = 2000): Promise<void> {
    try {
      await this.consumer.connect();
      this.logger.log(`Connected to kafka: ${this.brokers.join(',')}`);
    } catch (error) {
      this.logger.error(
        `Failed to connect to kafka: ${error}. Retrying in ${retryDelayMs}ms`,
      );
      await wait(retryDelayMs);
      await this.connectWithRetry(retryDelayMs);
    }
  }

  public async onApplicationShutdown(): Promise<void> {
    await this.consumer?.disconnect();
  }

  // #endregion Constructors (1)

  // #region Private Methods (1)

  private onCommentReceived(comment: DisqusComment) {
    this.logger.log(
      `💬 Comment received: ${comment.commentBody.disqusId} (${comment.commentBody.author.displayName} from ${comment.forumId})`,
    );
    this.eventBus.publish(new CommentEvent(comment));
  }

  // #endregion Private Methods (1)
}
