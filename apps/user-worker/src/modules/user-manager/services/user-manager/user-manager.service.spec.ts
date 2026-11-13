import { DisqusComment } from '@ehog90/spect-entities';
import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { BackfillProgressDataService } from '../../../mongo/services/backfill-progress-data/backfill-progress-data.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { OutdatedUsersSnapshotDataService } from '../../../mongo/services/outdated-users-snapshot-data/outdated-users-snapshot-data.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { BackfillProgressPublisherService } from '../backfill-progress-publisher/backfill-progress-publisher.service';
import { UserManagerService } from './user-manager.service';

const makeComment = (userId: string) =>
  ({ commentBody: { author: { userId } } }) as unknown as DisqusComment;

const outdatedCursor = (...users: { userId: string }[]) =>
  Promise.resolve(users);

const DAY_MS = 24 * 60 * 60 * 1000;
const savedUserUpdated = (userId: string, ageMs: number) => ({
  userId,
  status: 'ALIVE',
  updated: new Date(Date.now() - ageMs),
});

describe('UserManagerService', () => {
  let service: UserManagerService;
  let userFetcher: { getUserInfo: ReturnType<typeof vi.fn> };
  let redisCache: {
    updateUser: ReturnType<typeof vi.fn>;
    hasRecentFetch: ReturnType<typeof vi.fn>;
    markFetched: ReturnType<typeof vi.fn>;
  };
  let dao: {
    getUserSummary: ReturnType<typeof vi.fn>;
    upsertUser: ReturnType<typeof vi.fn>;
    updateUserStatistics: ReturnType<typeof vi.fn>;
    getOutdatedUsers: ReturnType<typeof vi.fn>;
    countOutdatedUsers: ReturnType<typeof vi.fn>;
  };
  let progressPublisher: { publish: ReturnType<typeof vi.fn> };
  let backfillProgressData: {
    createJob: ReturnType<typeof vi.fn>;
    updateProgress: ReturnType<typeof vi.fn>;
    markCompleted: ReturnType<typeof vi.fn>;
    markFailed: ReturnType<typeof vi.fn>;
    markCancelled: ReturnType<typeof vi.fn>;
  };
  let snapshotData: {
    createSnapshot: ReturnType<typeof vi.fn>;
    updateProcessingStatus: ReturnType<typeof vi.fn>;
    markCompleted: ReturnType<typeof vi.fn>;
    markFailed: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    userFetcher = {
      getUserInfo: vi.fn().mockResolvedValue(['ok', { userId: 'u' }]),
    };
    redisCache = {
      updateUser: vi.fn().mockResolvedValue(undefined),
      hasRecentFetch: vi.fn().mockResolvedValue(false),
      markFetched: vi.fn().mockResolvedValue(undefined),
    };
    dao = {
      getUserSummary: vi.fn().mockResolvedValue(null),
      upsertUser: vi.fn().mockResolvedValue(undefined),
      updateUserStatistics: vi.fn().mockResolvedValue(undefined),
      getOutdatedUsers: vi.fn().mockReturnValue(outdatedCursor()),
      countOutdatedUsers: vi.fn().mockResolvedValue(0),
    };
    progressPublisher = { publish: vi.fn().mockResolvedValue(undefined) };
    backfillProgressData = {
      createJob: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      markCompleted: vi.fn().mockResolvedValue(undefined),
      markFailed: vi.fn().mockResolvedValue(undefined),
      markCancelled: vi.fn().mockResolvedValue(undefined),
    };
    snapshotData = {
      createSnapshot: vi.fn().mockResolvedValue(undefined),
      updateProcessingStatus: vi.fn().mockResolvedValue(undefined),
      markCompleted: vi.fn().mockResolvedValue(undefined),
      markFailed: vi.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserManagerService,
        { provide: UserFetcherService, useValue: userFetcher },
        { provide: RedisCacheService, useValue: redisCache },
        { provide: DaoService, useValue: dao },
        {
          provide: BackfillProgressPublisherService,
          useValue: progressPublisher,
        },
        {
          provide: BackfillProgressDataService,
          useValue: backfillProgressData,
        },
        {
          provide: OutdatedUsersSnapshotDataService,
          useValue: snapshotData,
        },
      ],
    }).compile();

    service = module.get<UserManagerService>(UserManagerService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('records statistics immediately but refreshes the cache once the user goes quiet', async () => {
    dao.getUserSummary.mockResolvedValue(savedUserUpdated('u1', 0));

    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(30_000);
    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(30_000);

    expect(dao.updateUserStatistics).toHaveBeenCalledTimes(2);
    expect(redisCache.updateUser).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(30_000);

    expect(redisCache.updateUser).toHaveBeenCalledTimes(1);
  });

  it('debounces each user independently', async () => {
    dao.getUserSummary.mockImplementation(async (userId: string) =>
      savedUserUpdated(userId, 0),
    );

    await service.handleCommentReceived(makeComment('u1'));
    await service.handleCommentReceived(makeComment('u2'));
    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(redisCache.updateUser).toHaveBeenCalledTimes(2);
    expect(redisCache.updateUser).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ userId: 'u1' }),
    );
    expect(redisCache.updateUser).toHaveBeenCalledWith(
      'u2',
      expect.objectContaining({ userId: 'u2' }),
    );
  });

  it('starts a new quiet period after a refresh has fired', async () => {
    dao.getUserSummary.mockResolvedValue(savedUserUpdated('u1', 0));

    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);
    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(redisCache.updateUser).toHaveBeenCalledTimes(2);
  });

  it('fetches and saves a new user from Disqus before caching', async () => {
    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(userFetcher.getUserInfo).toHaveBeenCalledWith('u1');
    expect(dao.upsertUser).toHaveBeenCalledTimes(1);
    expect(redisCache.markFetched).toHaveBeenCalledWith('u1', DAY_MS);
    expect(redisCache.updateUser).toHaveBeenCalledWith('u1', undefined);
  });

  it('treats a statistics-only stub document as a new user', async () => {
    dao.getUserSummary.mockResolvedValueOnce({
      userId: 'u1',
      names: { d: 'D', u: 'U' },
    });

    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(userFetcher.getUserInfo).toHaveBeenCalledWith('u1');
    expect(dao.upsertUser).toHaveBeenCalledTimes(1);
  });

  it('reuses the single user read for a recently updated user without calling Disqus', async () => {
    const savedUser = savedUserUpdated('u1', 2 * 60 * 60 * 1000);
    dao.getUserSummary.mockResolvedValueOnce(savedUser);

    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(dao.getUserSummary).toHaveBeenCalledTimes(1);
    expect(userFetcher.getUserInfo).not.toHaveBeenCalled();
    expect(dao.upsertUser).not.toHaveBeenCalled();
    expect(redisCache.markFetched).toHaveBeenCalledWith(
      'u1',
      DAY_MS - 2 * 60 * 60 * 1000 - 60_000,
    );
    expect(redisCache.updateUser).toHaveBeenCalledWith('u1', savedUser);
  });

  it('refetches a user whose last update is older than a day', async () => {
    dao.getUserSummary.mockResolvedValueOnce(
      savedUserUpdated('u1', DAY_MS + 1000),
    );

    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(userFetcher.getUserInfo).toHaveBeenCalledWith('u1');
    expect(dao.upsertUser).toHaveBeenCalledTimes(1);
    expect(redisCache.markFetched).toHaveBeenCalledWith('u1', DAY_MS);
  });

  it('only refreshes the cache while the Redis marker exists', async () => {
    redisCache.hasRecentFetch.mockResolvedValue(true);

    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(dao.getUserSummary).not.toHaveBeenCalled();
    expect(userFetcher.getUserInfo).not.toHaveBeenCalled();
    expect(redisCache.markFetched).not.toHaveBeenCalled();
    expect(redisCache.updateUser).toHaveBeenCalledWith('u1', undefined);
  });

  it('does not write the marker when the Disqus fetch fails', async () => {
    userFetcher.getUserInfo.mockRejectedValueOnce(new Error('Disqus down'));

    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(dao.upsertUser).not.toHaveBeenCalled();
    expect(redisCache.markFetched).not.toHaveBeenCalled();
    expect(redisCache.updateUser).not.toHaveBeenCalled();
  });

  it('updates one user on demand and marks it as fetched', async () => {
    await service.updateOneUser('u1');

    expect(dao.upsertUser).toHaveBeenCalledWith('u1', 'ok', { userId: 'u' });
    expect(redisCache.markFetched).toHaveBeenCalledWith('u1', DAY_MS);
    expect(redisCache.updateUser).toHaveBeenCalledWith('u1', undefined);
  });

  it('schedules a fresh refresh after a failed one', async () => {
    dao.getUserSummary.mockResolvedValue(savedUserUpdated('u1', 0));
    redisCache.updateUser.mockRejectedValueOnce(new Error('redis down'));

    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);
    await service.handleCommentReceived(makeComment('u1'));
    await vi.advanceTimersByTimeAsync(60_000);

    expect(redisCache.updateUser).toHaveBeenCalledTimes(2);
  });

  it('refreshes outdated users for the requested hours', async () => {
    dao.countOutdatedUsers.mockResolvedValue(2);
    dao.getOutdatedUsers.mockReturnValue(
      outdatedCursor({ userId: 'u1' }, { userId: 'u2' }),
    );
    userFetcher.getUserInfo.mockResolvedValue(['ALIVE', { userId: 'x' }]);

    await service.checkOutdatedUsers(6);

    expect(dao.getOutdatedUsers).toHaveBeenCalledWith(6);
    expect(userFetcher.getUserInfo).toHaveBeenCalledTimes(2);
    expect(dao.upsertUser).toHaveBeenCalledWith('u1', 'ALIVE', { userId: 'x' });
    expect(redisCache.markFetched).toHaveBeenCalledTimes(2);
    expect(redisCache.updateUser).toHaveBeenCalledWith('u2', undefined);
  });

  it('skips an outdated user whose fetch fails and keeps going', async () => {
    dao.countOutdatedUsers.mockResolvedValue(2);
    dao.getOutdatedUsers.mockReturnValue(
      outdatedCursor({ userId: 'u1' }, { userId: 'u2' }),
    );
    userFetcher.getUserInfo
      .mockRejectedValueOnce(new Error('Disqus unavailable'))
      .mockResolvedValueOnce(['ALIVE', { userId: 'x' }]);

    await service.checkOutdatedUsers(6);

    expect(dao.upsertUser).toHaveBeenCalledTimes(1);
    expect(dao.upsertUser).toHaveBeenCalledWith('u2', 'ALIVE', { userId: 'x' });
    expect(redisCache.updateUser).toHaveBeenCalledTimes(1);
    expect(redisCache.updateUser).toHaveBeenCalledWith('u2', undefined);
  });

  it('logs the users to process and the processed count', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log');
    dao.countOutdatedUsers.mockResolvedValue(2);
    dao.getOutdatedUsers.mockReturnValue(
      outdatedCursor({ userId: 'u1' }, { userId: 'u2' }),
    );
    userFetcher.getUserInfo
      .mockRejectedValueOnce(new Error('Disqus unavailable'))
      .mockResolvedValueOnce(['ALIVE', { userId: 'x' }]);

    await service.checkOutdatedUsers(6);

    expect(dao.countOutdatedUsers).toHaveBeenCalledWith(6);
    expect(logSpy).toHaveBeenCalledWith(
      '🔄 Backfilling 2 users not updated in the last 6 hour(s)...',
    );
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        '✅ Backfill completed: 1 updated, 1 skipped, 2/2 processed',
      ),
    );
    logSpy.mockRestore();
  });

  it('tracks each backfill as a job with a snapshot of its users', async () => {
    dao.countOutdatedUsers.mockResolvedValue(2);
    dao.getOutdatedUsers.mockReturnValue(
      outdatedCursor({ userId: 'u1' }, { userId: 'u2' }),
    );
    userFetcher.getUserInfo
      .mockRejectedValueOnce(new Error('Disqus unavailable'))
      .mockResolvedValueOnce(['ALIVE', { userId: 'x' }]);

    await service.checkOutdatedUsers(6);

    const jobId = backfillProgressData.createJob.mock.calls[0][0];
    expect(jobId).toMatch(/^[A-Za-z0-9_-]{21}$/);
    expect(backfillProgressData.createJob).toHaveBeenCalledWith(jobId, 6);
    expect(backfillProgressData.updateProgress).toHaveBeenCalledWith(jobId, {
      status: 'started',
      total: 2,
    });

    const snapshotId = snapshotData.createSnapshot.mock.calls[0][0];
    expect(snapshotId).toMatch(/^[A-Za-z0-9_-]{21}$/);
    expect(snapshotData.createSnapshot).toHaveBeenCalledWith(
      snapshotId,
      jobId,
      ['u1', 'u2'],
      6,
    );
    expect(snapshotData.updateProcessingStatus).toHaveBeenCalledWith(
      snapshotId,
      0,
      'in_progress',
    );

    expect(backfillProgressData.markCompleted).toHaveBeenCalledWith(jobId, {
      processed: 2,
      updated: 1,
      failed: 1,
    });
    expect(snapshotData.markCompleted).toHaveBeenCalledWith(snapshotId);
    expect(backfillProgressData.markFailed).not.toHaveBeenCalled();
  });

  it('marks the job and snapshot failed when the backfill errors', async () => {
    dao.countOutdatedUsers.mockResolvedValue(1);
    dao.getOutdatedUsers.mockReturnValue(outdatedCursor({ userId: 'u1' }));
    dao.getOutdatedUsers.mockImplementationOnce(() => {
      throw new Error('mongo down');
    });

    await expect(service.checkOutdatedUsers(6)).rejects.toThrow('mongo down');

    const jobId = backfillProgressData.createJob.mock.calls[0][0];
    expect(backfillProgressData.markFailed).toHaveBeenCalledWith(
      jobId,
      'Error: mongo down',
    );
    expect(snapshotData.createSnapshot).not.toHaveBeenCalled();
    expect(snapshotData.markFailed).not.toHaveBeenCalled();
  });

  it('marks the job cancelled when a run is cancelled before backfilling', async () => {
    const controller = new AbortController();
    dao.countOutdatedUsers.mockImplementation(async () => {
      controller.abort();
      return 2;
    });

    await service.checkOutdatedUsers(6, controller.signal);

    const jobId = backfillProgressData.createJob.mock.calls[0][0];
    expect(backfillProgressData.markCancelled).toHaveBeenCalledWith(jobId);
    expect(dao.getOutdatedUsers).not.toHaveBeenCalled();
    expect(snapshotData.createSnapshot).not.toHaveBeenCalled();
  });

  it('backfills every outdated user found, not a random subset', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log');
    const users = Array.from({ length: 10_001 }, (_, i) => ({
      userId: `u${i}`,
    }));
    dao.countOutdatedUsers.mockResolvedValue(users.length);
    dao.getOutdatedUsers.mockReturnValue(outdatedCursor(...users));

    await service.checkOutdatedUsers(6);

    expect(dao.getOutdatedUsers).toHaveBeenCalledTimes(1);
    expect(dao.getOutdatedUsers).toHaveBeenCalledWith(6);
    expect(userFetcher.getUserInfo).toHaveBeenCalledTimes(10_001);
    expect(logSpy).toHaveBeenCalledWith(
      '🔄 Backfilling 10001 users not updated in the last 6 hour(s)...',
    );
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        '✅ Backfill completed: 10001 updated, 0 skipped, 10001/10001 processed',
      ),
    );
    logSpy.mockRestore();
  });

  it('cancels the running check when a new one starts', async () => {
    const users = Array.from({ length: 25 }, (_, i) => ({ userId: `u${i}` }));
    dao.countOutdatedUsers.mockResolvedValue(25);
    dao.getOutdatedUsers
      .mockReturnValueOnce(outdatedCursor(...users))
      .mockReturnValueOnce(outdatedCursor({ userId: 'next' }));
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    userFetcher.getUserInfo.mockImplementation(async () => {
      await gate;
      return ['ALIVE', { userId: 'x' }];
    });

    service.startOutdatedUsersCheck(6);
    await vi.waitUntil(() => userFetcher.getUserInfo.mock.calls.length === 10);
    service.startOutdatedUsersCheck(6);
    release();
    await vi.waitUntil(() =>
      progressPublisher.publish.mock.calls.some(
        ([message]) => message.status === 'completed',
      ),
    );

    expect(userFetcher.getUserInfo).toHaveBeenCalledTimes(11);
    const completed = progressPublisher.publish.mock.calls
      .map(([message]) => message)
      .filter((message) => message.status === 'completed');
    expect(completed).toEqual([
      expect.objectContaining({ processed: 1, updated: 1 }),
    ]);
  });

  it('logs progress every 100 processed outdated users', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log');
    const users = Array.from({ length: 250 }, (_, i) => ({ userId: `u${i}` }));
    dao.countOutdatedUsers.mockResolvedValue(250);
    dao.getOutdatedUsers.mockReturnValue(outdatedCursor(...users));

    await service.checkOutdatedUsers(6);

    expect(logSpy).toHaveBeenCalledWith(
      '📊 Outdated users progress: 100/250 processed (100 updated, 0 skipped)',
    );
    expect(logSpy).toHaveBeenCalledWith(
      '📊 Outdated users progress: 200/250 processed (200 updated, 0 skipped)',
    );
    expect(logSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('progress: 300/'),
    );
    logSpy.mockRestore();
  });

  it('fetches outdated users ten at a time', async () => {
    const users = Array.from({ length: 12 }, (_, i) => ({ userId: `u${i}` }));
    dao.countOutdatedUsers.mockResolvedValue(users.length);
    dao.getOutdatedUsers.mockReturnValue(outdatedCursor(...users));
    let inFlight = 0;
    let maxInFlight = 0;
    userFetcher.getUserInfo.mockImplementation(async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await Promise.resolve();
      inFlight--;
      return ['ALIVE', { userId: 'x' }];
    });

    await service.checkOutdatedUsers(6);

    expect(userFetcher.getUserInfo).toHaveBeenCalledTimes(12);
    expect(maxInFlight).toBe(10);
    expect(dao.upsertUser).toHaveBeenCalledTimes(12);
  });

  it('publishes progress to Kafka after each processed user, in order', async () => {
    dao.countOutdatedUsers.mockResolvedValue(3);
    dao.getOutdatedUsers.mockReturnValue(
      outdatedCursor({ userId: 'u1' }, { userId: 'u2' }, { userId: 'u3' }),
    );
    userFetcher.getUserInfo
      .mockRejectedValueOnce(new Error('Disqus unavailable'))
      .mockResolvedValue(['ALIVE', { userId: 'x' }]);

    await service.checkOutdatedUsers(6);

    const progress = progressPublisher.publish.mock.calls
      .map(([message]) => message)
      .filter((message) => message.status === 'in_progress');
    expect(progress.map((message) => message.processed)).toEqual([1, 2, 3]);
    expect(progress.at(-1)).toMatchObject({ updated: 2, failed: 1 });
  });

  it('runs each outdated users check without a Redis lock', async () => {
    expect(service.startOutdatedUsersCheck(24)).toBeUndefined();
    expect(service.startOutdatedUsersCheck(24)).toBeUndefined();

    await vi.waitUntil(() => dao.countOutdatedUsers.mock.calls.length === 2);
    expect(dao.countOutdatedUsers).toHaveBeenCalledTimes(2);
  });
});
