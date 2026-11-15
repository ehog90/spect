import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

import { KafkaProducerService } from '../../../kafka/services/kafka-producer/kafka-producer.service';

const CHECK_OUTDATED_USERS_CRON =
  process.env.OUTDATED_USERS_CRON ?? '30 11,23 * * *';
const CRON_TIME_ZONE = process.env.OUTDATED_USERS_CRON_TZ ?? 'Europe/Budapest';
const OUTDATED_USERS_HOURS = 24;

@Injectable()
export class OutdatedUsersCheckService {
  private readonly logger = new Logger(OutdatedUsersCheckService.name);

  constructor(private readonly kafkaProducerService: KafkaProducerService) {}

  @Cron(CHECK_OUTDATED_USERS_CRON, {
    name: 'check-outdated-users',
    timeZone: CRON_TIME_ZONE,
    waitForCompletion: false,
  })
  public async checkOutdatedUsers(): Promise<void> {
    this.logger.log(
      `🚀 Publishing check-outdated-users (hours=${OUTDATED_USERS_HOURS})`,
    );
    try {
      await this.kafkaProducerService.publishCheckOutdatedUsers({
        hours: OUTDATED_USERS_HOURS,
        requestedAt: new Date().toISOString(),
      });
      this.logger.log(`✅ check-outdated-users message published`);
    } catch (error) {
      this.logger.error(`❌ Failed to publish check-outdated-users: ${error}`);
    }
  }
}
