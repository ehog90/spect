import { HttpService } from '@nestjs/axios';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { AxiosError, type AxiosResponse } from 'axios';
import { of, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { OutdatedUsersCheckService } from './outdated-users-check.service';

const axiosError = (status: number) =>
  new AxiosError('request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
  } as AxiosResponse);

describe('OutdatedUsersCheckService', () => {
  let service: OutdatedUsersCheckService;
  let httpPost: Mock;
  let logError: Mock;
  let logWarn: Mock;
  let logLog: Mock;
  const originalUserWorkerUrl = process.env.USER_WORKER_URL;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.USER_WORKER_URL;
    httpPost = vi.fn();
    logLog = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    logWarn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    logError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    service = new OutdatedUsersCheckService({
      post: httpPost,
    } as unknown as HttpService);
  });

  afterEach(() => {
    if (originalUserWorkerUrl === undefined) {
      delete process.env.USER_WORKER_URL;
    } else {
      process.env.USER_WORKER_URL = originalUserWorkerUrl;
    }
    vi.restoreAllMocks();
  });

  it('posts to the user-worker with hours=24', async () => {
    httpPost.mockReturnValue(
      of({ status: 202, data: { status: 'started', hours: 24 } }),
    );

    await service.checkOutdatedUsers();

    expect(httpPost).toHaveBeenCalledTimes(1);
    expect(httpPost).toHaveBeenCalledWith(
      'http://localhost:6525/user-manager/check-outdated-users',
      undefined,
      expect.objectContaining({ params: { hours: 24 } }),
    );
    expect(logError).not.toHaveBeenCalled();
  });

  it('uses USER_WORKER_URL when it is set', async () => {
    process.env.USER_WORKER_URL = 'http://spect-user-worker:6525';
    httpPost.mockReturnValue(of({ status: 202, data: {} }));

    await service.checkOutdatedUsers();

    expect(httpPost).toHaveBeenCalledWith(
      'http://spect-user-worker:6525/user-manager/check-outdated-users',
      undefined,
      expect.anything(),
    );
  });

  it('warns instead of failing when a run is already active (409)', async () => {
    httpPost.mockReturnValue(throwError(() => axiosError(409)));

    await expect(service.checkOutdatedUsers()).resolves.toBeUndefined();

    expect(logWarn).toHaveBeenCalledTimes(1);
    expect(logError).not.toHaveBeenCalled();
  });

  it('logs an error for other failures without throwing', async () => {
    httpPost.mockReturnValue(throwError(() => axiosError(500)));

    await expect(service.checkOutdatedUsers()).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logWarn).not.toHaveBeenCalled();
    expect(logLog).toHaveBeenCalled();
  });
});

describe('OutdatedUsersCheckService cron schedule', () => {
  it('registers a monthly 13:00 job on the 30th that calls the user-worker', async () => {
    const httpPost = vi.fn().mockReturnValue(of({ status: 202, data: {} }));
    const moduleRef = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        OutdatedUsersCheckService,
        { provide: HttpService, useValue: { post: httpPost } },
      ],
    }).compile();
    await moduleRef.init();

    const job = moduleRef
      .get(SchedulerRegistry)
      .getCronJob('check-outdated-users');

    expect(job.cronTime.source).toBe('0 13 30 * *');
    const nextRunHour = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Budapest',
      hour: 'numeric',
      hour12: false,
    }).format(job.nextDate().toJSDate());
    expect(nextRunHour).toBe('13');
    await moduleRef.close();
  });
});
