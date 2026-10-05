import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Kafka, logLevel, type Consumer } from 'kafkajs';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type {
  Comment,
  SavedMedia,
  TickEvent,
  Vote,
} from '../types/live-events.types.js';

const TOPIC_EMOJIS: Record<string, string> = {
  comments: '💬',
  saved_media: '🖼️',
  ticks: '⏱️',
  votes: '🗳️',
  regorings: '🔁',
};

const TOPICS = Object.keys(TOPIC_EMOJIS);
const DEFAULT_BROKERS = ['localhost:9094'];
const DEFAULT_CONSUMER_GROUP_ID = 'spect-comment-stream';

@Injectable()
export class CommentConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly brokers = this.getBrokers();
  private readonly consumer: Consumer;
  private shuttingDown = false;
  private connected = false;

  constructor(private readonly liveEventsGateway: LiveEventsGateway) {
    const kafka = new Kafka({
      clientId: 'spect-comment-stream',
      brokers: this.brokers,
      logLevel: logLevel.NOTHING,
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
              this.liveEventsGateway.emitComment(comment);
              break;
            }
            case 'saved_media': {
              const media = JSON.parse(raw) as SavedMedia;
              this.liveEventsGateway.emitSavedMedia(media);
              break;
            }
            case 'votes': {
              const vote = JSON.parse(raw) as Vote;
              this.liveEventsGateway.emitVote(vote);
              break;
            }
            case 'ticks': {
              const tick = JSON.parse(raw) as TickEvent;
              this.liveEventsGateway.emitTick(tick);
              break;
            }
            case 'regorings': {
              const regoring = JSON.parse(raw) as Comment;
              this.liveEventsGateway.emitRegoring(regoring);
              break;
            }
          }
        },
      });
    } catch {}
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
        return;
      } catch (error) {
        if (this.shuttingDown) return;
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }
}
