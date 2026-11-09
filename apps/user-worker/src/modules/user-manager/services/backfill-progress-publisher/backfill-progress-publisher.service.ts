import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { Kafka, Producer } from 'kafkajs';

const BACKFILL_PROGRESS_TOPIC = 'outdated_users_backfill_progress';
const BACKFILL_PROGRESS_KEY = 'outdated_users_backfill_progress';

export type OutdatedUsersBackfillProgressMessage = {
  startedAt: string;
  status: 'started' | 'in_progress' | 'completed';
  total: number;
  processed: number;
  updated: number;
  failed: number;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class BackfillProgressPublisherService
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(BackfillProgressPublisherService.name);
  private readonly brokers = (
    process.env.KAFKA_BROKERS ?? 'localhost:9094'
  ).split(',');
  private producer: Producer;

  public async onModuleInit(): Promise<void> {
    const kafka = new Kafka({
      clientId: 'spect-user-worker-publisher',
      brokers: this.brokers,
    });
    this.producer = kafka.producer();
    await this.connectWithRetry();
  }

  private async connectWithRetry(retryDelayMs = 2000): Promise<void> {
    try {
      await this.producer.connect();
      this.logger.log(
        `Producer connected to kafka: ${this.brokers.join(',')}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to connect producer: ${error}. Retrying in ${retryDelayMs}ms`,
      );
      await wait(retryDelayMs);
      await this.connectWithRetry(retryDelayMs);
    }
  }

  public async onApplicationShutdown(): Promise<void> {
    await this.producer?.disconnect();
  }

  public async publish(
    message: OutdatedUsersBackfillProgressMessage,
  ): Promise<void> {
    try {
      await this.producer.send({
        topic: BACKFILL_PROGRESS_TOPIC,
        messages: [
          { key: BACKFILL_PROGRESS_KEY, value: JSON.stringify(message) },
        ],
      });
    } catch (error) {
      this.logger.error(`Failed to publish backfill progress: ${error}`);
    }
  }
}
