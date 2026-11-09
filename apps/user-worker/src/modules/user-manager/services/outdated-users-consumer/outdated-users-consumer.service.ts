import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { Consumer, Kafka } from 'kafkajs';

import { UserManagerService } from '../user-manager/user-manager.service';

const OUTDATED_USERS_TOPIC = 'check_outdated_users';

type CheckOutdatedUsersMessage = {
  hours: number;
  requestedAt: string;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class OutdatedUsersConsumerService
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(OutdatedUsersConsumerService.name);
  private readonly brokers = (
    process.env.KAFKA_BROKERS ?? 'localhost:9094'
  ).split(',');
  // Separate from the comment subscriber's group: the group leader only assigns partitions for its own topics, so a shared group starves one of them.
  private readonly groupId = `${
    process.env.KAFKA_CONSUMER_GROUP_ID ?? 'spect-user-worker'
  }-outdated-users`;
  private consumer: Consumer;

  constructor(private readonly userManager: UserManagerService) {}

  public async onModuleInit(): Promise<void> {
    const kafka = new Kafka({
      clientId: 'spect-user-worker',
      brokers: this.brokers,
    });
    this.consumer = kafka.consumer({
      groupId: this.groupId,
      retry: { restartOnFailure: async () => true },
    });
    await this.connectWithRetry();
    await this.consumer.subscribe({
      topic: OUTDATED_USERS_TOPIC,
      fromBeginning: false,
    });
    await this.consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        if (!message.value) return;
        try {
          const payload: CheckOutdatedUsersMessage = JSON.parse(
            message.value.toString(),
          );
          this.logger.log(
            `📬 Received check command (hours=${payload.hours}, requestedAt=${payload.requestedAt})`,
          );
          void this.userManager.startOutdatedUsersCheck(payload.hours);
        } catch (error) {
          this.logger.error(
            `Skipping message ${topic}[${partition}]@${message.offset}: ${error}`,
          );
        }
      },
    });
  }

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
}
