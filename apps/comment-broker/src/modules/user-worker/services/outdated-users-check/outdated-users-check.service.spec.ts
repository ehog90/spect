import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import type { Mock } from 'vitest';

import { KafkaProducerService } from '../../../kafka/services/kafka-producer/kafka-producer.service';
import { OutdatedUsersCheckService } from './outdated-users-check.service';

describe('OutdatedUsersCheckService', () => {
  let service: OutdatedUsersCheckService;
  let publishCheckOutdatedUsers: Mock;
  let logError: Mock;
  let logLog: Mock;

  beforeEach(() => {
    vi.clearAllMocks();
    publishCheckOutdatedUsers = vi.fn().mockResolvedValue(undefined);
    logLog = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    logError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    service = new OutdatedUsersCheckService({
      publishCheckOutdatedUsers,
    } as unknown as KafkaProducerService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('publishes check-outdated-users with hours=24', async () => {
    await service.checkOutdatedUsers();

    expect(publishCheckOutdatedUsers).toHaveBeenCalledTimes(1);
    expect(publishCheckOutdatedUsers).toHaveBeenCalledWith(
      expect.objectContaining({ hours: 24 }),
    );
    expect(logError).not.toHaveBeenCalled();
  });

  it('includes a requestedAt ISO timestamp in the message', async () => {
    const before = new Date().toISOString();
    await service.checkOutdatedUsers();
    const after = new Date().toISOString();

    const message = publishCheckOutdatedUsers.mock.calls[0][0];
    expect(message.requestedAt >= before).toBe(true);
    expect(message.requestedAt <= after).toBe(true);
  });

  it('logs an error for publish failures without throwing', async () => {
    publishCheckOutdatedUsers.mockRejectedValue(new Error('broker down'));

    await expect(service.checkOutdatedUsers()).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logLog).toHaveBeenCalled();
  });
});

describe('OutdatedUsersCheckService cron schedule', () => {
  it("registers a cron job at 0:20, 6:20, 12:20, and 18:20 o'clock", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        OutdatedUsersCheckService,
        {
          provide: KafkaProducerService,
          useValue: {
            publishCheckOutdatedUsers: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();
    await moduleRef.init();

    const job = moduleRef
      .get(SchedulerRegistry)
      .getCronJob('check-outdated-users');

    expect(job.cronTime.source).toBe('20 0,6,12,18 * * *');
    await moduleRef.close();
  });
});
