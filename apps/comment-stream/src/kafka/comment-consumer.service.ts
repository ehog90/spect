import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Kafka, type Consumer } from 'kafkajs';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { Comment, TickEvent, Vote } from '../types/live-events.types.js';

const TOPIC_EMOJIS: Record<string, string> = {
  comments: '💬',
  ticks: '⏱️',
  votes: '🗳️',
};

const TOPICS = Object.keys(TOPIC_EMOJIS);
const DEFAULT_BROKERS = ['localhost:9094'];
const DEFAULT_CONSUMER_GROUP_ID = 'spect-comment-stream';

@Injectable()
export class CommentConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CommentConsumerService.name);
  private readonly brokers = this.getBrokers();
  private readonly consumer: Consumer;
  private shuttingDown = false;
  private connected = false;

  constructor(private readonly liveEventsGateway: LiveEventsGateway) {
    const kafka = new Kafka({
      clientId: 'spect-comment-stream',
      brokers: this.brokers,
    });
    this.consumer = kafka.consumer({
      groupId:
        process.env.KAFKA_CONSUMER_GROUP_ID || DEFAULT_CONSUMER_GROUP_ID,
    });
  }

  onModuleInit(): void {
    void this.connectAndConsume();
  }

  async onModuleDestroy(): Promise<void> {
    this.shuttingDown = true;
    if (this.connected) {
      await this.consumer.disconnect();
    }
  }

  private getBrokers(): string[] {
    const configuredBrokers = process.env.KAFKA_BROKERS
      ?.split(',')
      .map((broker) => broker.trim())
      .filter(Boolean);
    return configuredBrokers?.length ? configuredBrokers : DEFAULT_BROKERS;
  }

  private async connectAndConsume(): Promise<void> {
    await this.connectWithRetry();
    if (this.shuttingDown) return;

    try {
      await this.consumer.subscribe({ topics: TOPICS, fromBeginning: false });
      await this.consumer.run({
        eachMessage: async ({ topic, message }) => {
          const raw = message.value!.toString();

          switch (topic) {
            case 'comments': {
              const comment = JSON.parse(raw) as Comment;
              const author = comment.commentBody.author;
              this.logger.log(
                `💬 Comment by ${author.displayName || author.userName || author.userId}`,
              );
              this.liveEventsGateway.emitComment(comment);
              break;
            }
            case 'votes': {
              const vote = JSON.parse(raw) as Vote;
              this.logger.log(
                `🗳️ Vote by ${vote.voterUserId || vote.recipientUserId} on comment ${vote.commentId}`,
              );
              this.liveEventsGateway.emitVote(vote);
              break;
            }
            case 'ticks': {
              const tick = JSON.parse(raw) as TickEvent;
              this.logger.log(
                `⏱️ ${tick.eventType} for comment ${tick.commentId} in thread ${tick.threadId}`,
              );
              this.liveEventsGateway.emitTick(tick);
              break;
            }
            default:
              this.logger.warn(`📨 Ignoring unsubscribed Kafka topic: ${topic}`);
          }
        },
      });
    } catch (error) {
      this.logger.error(`Failed to start Kafka consumer: ${error}`);
    }
  }

  private async connectWithRetry(retryDelayMs = 2000): Promise<void> {
    while (!this.shuttingDown) {
      try {
        await this.consumer.connect();
        if (this.shuttingDown) {
          await this.consumer.disconnect();
          return;
        }
        this.connected = true;
        this.logger.log(`Connected to kafka: ${this.brokers.join(',')}`);
        return;
      } catch (error) {
        if (this.shuttingDown) return;
        this.logger.error(
          `Failed to connect to kafka: ${error}. Retrying in ${retryDelayMs}ms`,
        );
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

}
