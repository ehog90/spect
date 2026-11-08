import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';

const CHECK_OUTDATED_USERS_CRON = '0 13 30 * *';
const CRON_TIME_ZONE = process.env.OUTDATED_USERS_CRON_TZ ?? 'Europe/Budapest';
const OUTDATED_USERS_HOURS = 24;
const REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_USER_WORKER_URL = 'http://localhost:6525';

@Injectable()
export class OutdatedUsersCheckService {
  private readonly logger = new Logger(OutdatedUsersCheckService.name);

  constructor(private readonly httpService: HttpService) {}

  @Cron(CHECK_OUTDATED_USERS_CRON, {
    name: 'check-outdated-users',
    timeZone: CRON_TIME_ZONE,
    waitForCompletion: true,
  })
  public async checkOutdatedUsers(): Promise<void> {
    const baseUrl = process.env.USER_WORKER_URL ?? DEFAULT_USER_WORKER_URL;
    const url = `${baseUrl}/user-manager/check-outdated-users`;

    this.logger.log(
      `🚀 Requesting outdated users check on user-worker (hours=${OUTDATED_USERS_HOURS})`,
    );
    try {
      const response = await firstValueFrom(
        this.httpService.post(url, undefined, {
          params: { hours: OUTDATED_USERS_HOURS },
          timeout: REQUEST_TIMEOUT_MS,
        }),
      );
      this.logger.log(
        `✅ Outdated users check started on user-worker (status ${response.status})`,
      );
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        this.logger.warn(
          `⚠️ Outdated users check skipped, a run is already active on user-worker`,
        );
        return;
      }
      this.logger.error(
        `❌ Failed to request outdated users check on user-worker: ${error}`,
      );
    }
  }
}
