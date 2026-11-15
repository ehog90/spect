import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Producer } from 'kafkajs';

import { KafkaService } from '../../../kafka/services/kafka/kafka.service';

const BACKFILL_PROGRESS_TOPIC = 'outdated_users_backfill_progress';
const BACKFILL_PROGRESS_KEY = 'outdated_users_backfill_progress';

export type OutdatedUsersBackfillProgressMessage = {
  startedAt: string;
  status: 'counting' | 'started' | 'in_progress' | 'completed';
  // null while counting, when the total is not yet known.
  total: number | null;
  processed: number;
  updated: number;
  failed: number;
  // 100 when status is 'completed', otherwise undefined
  finalCompleted?: number;
};

@Injectable()
export class BackfillProgressPublisherService implements OnModuleInit {
  private readonly logger = new Logger(BackfillProgressPublisherService.name);
  private producer: Producer;

  constructor(private readonly kafka: KafkaService) {}

  public async onModuleInit(): Promise<void> {
    this.producer = await this.kafka.createProducer();
  }

  public async publish(
    message: OutdatedUsersBackfillProgressMessage,
  ): Promise<void> {
    try {
      this.logger.debug(
        `📤 Publishing backfill progress: status=${message.status}, processed=${message.processed}/${message.total}, updated=${message.updated}, failed=${message.failed}`,
      );
      await this.producer.send({
        topic: BACKFILL_PROGRESS_TOPIC,
        messages: [
          { key: BACKFILL_PROGRESS_KEY, value: JSON.stringify(message) },
        ],
      });
      this.logger.debug(
        `✅ Backfill progress published to Kafka (status=${message.status})`,
      );
    } catch (error) {
      this.logger.error(
        `❌ Failed to publish backfill progress (status=${message.status}): ${error}`,
      );
    }
  }
}
