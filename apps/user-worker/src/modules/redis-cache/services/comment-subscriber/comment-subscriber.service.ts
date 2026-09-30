import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';
import { Consumer, Kafka } from 'kafkajs';

import { DisqusComment } from '../../entities/shared/comment';
import { CommentEvent } from '../../events/comment.event';

const COMMENTS_RAW_TOPIC = 'comments_raw';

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
    });

    this.consumer = kafka.consumer({ groupId: this.groupId });
    await this.connectWithRetry();

    await this.consumer.subscribe({
      topic: COMMENTS_RAW_TOPIC,
      fromBeginning: false,
    });

    await this.consumer.run({
      eachMessage: async ({ message }) => {
        if (!message.value) {
          return;
        }

        this.onCommentReceived(JSON.parse(message.value.toString()));
      },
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
