import { BadRequestException, ConflictException, Logger } from '@nestjs/common';

import { BackfillProgressMessage } from '../../../kafka/services/kafka-producer/kafka-producer.service';
import { BackfillService } from './backfill.service';

describe('BackfillService', () => {
  let service: BackfillService;
  let published: BackfillProgressMessage[];
  let releaseFetch: () => void;
  let fetchGate: Promise<void>;

  const commentData = { getLatestComments: vi.fn() };
  const watchedForumData = { getActiveWatchedForums: vi.fn() };
  const fetcher = { getLatestCommentFromForum: vi.fn() };
  const commentManager = { bulkAddComments: vi.fn() };
  const redisCache = {
    commentExpirationTimeoutSec: 7 * 24 * 60 * 60,
    commentCacheWindowStart: vi.fn(() => new Date(0)),
    cacheCommentKeysFrom: vi.fn(),
  };
  const kafka = { publishBackfillProgress: vi.fn() };

  const settle = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    published = [];
    fetchGate = new Promise((resolve) => (releaseFetch = resolve));
    watchedForumData.getActiveWatchedForums.mockResolvedValue([
      { disqusId: 'a', name: 'A' },
      { disqusId: 'b', name: 'B' },
    ]);
    commentData.getLatestComments.mockReturnValue({ cursor: () => ({}) });
    redisCache.cacheCommentKeysFrom.mockResolvedValue(0);
    fetcher.getLatestCommentFromForum.mockImplementation(
      async (forumId: string) => {
        await fetchGate;
        return forumId === 'a' ? [] : [];
      },
    );
    commentManager.bulkAddComments.mockResolvedValue(undefined);
    kafka.publishBackfillProgress.mockImplementation(
      async (m: BackfillProgressMessage) => {
        published.push(m);
      },
    );
    service = new BackfillService(
      commentData as never,
      watchedForumData as never,
      fetcher as never,
      commentManager as never,
      redisCache as never,
      kafka as never,
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it('returns immediately and rejects a second start while running', async () => {
    const started = service.start(24);

    expect(started.backfillId).toBeDefined();
    expect(service.isRunning).toBe(true);
    expect(() => service.start(1)).toThrow(ConflictException);

    releaseFetch();
    await settle();
    expect(service.isRunning).toBe(false);
    expect(() => service.start(1)).not.toThrow();
    releaseFetch();
    await settle();
  });

  it('validates the hours parameter', () => {
    expect(() => service.start(NaN)).toThrow(BadRequestException);
    expect(() => service.start(0)).toThrow(BadRequestException);
    expect(service.isRunning).toBe(false);
  });

  it('clamps lookback to the comment cache window and warns', async () => {
    const started = service.start(500);

    const lookbackMs =
      started.startTime.getTime() - started.earliestTime.getTime();
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.stringContaining('clamping'),
    );
    expect(lookbackMs).toBe(7 * 24 * 60 * 60 * 1000);
    releaseFetch();
    await settle();
  });

  it('publishes started, per-forum progress and completed with counts', async () => {
    fetcher.getLatestCommentFromForum.mockImplementation(
      async (forumId: string) => {
        await fetchGate;
        return forumId === 'a' ? [{}, {}] : [{}];
      },
    );
    const bulk = vi
      .spyOn(
        (
          await vi.importActual<typeof import('@ehog90/spect-entities')>(
            '@ehog90/spect-entities',
          )
        ).DisqusComment,
        'fromRestPost',
      )
      .mockReturnValue({});

    service.start(24);
    releaseFetch();
    await settle();
    await settle();

    expect(published[0].status).toBe('started');
    expect(published.map((m) => m.status)).toEqual([
      'started',
      'in_progress',
      'in_progress',
      'in_progress',
      'completed',
    ]);
    const last = published[published.length - 1];
    expect(last.totalComments).toBe(3);
    expect(last.forumsCompleted).toBe(2);
    expect(last.forumsTotal).toBe(2);
    expect(last.finishedAt).not.toBeNull();
    expect(last.forums).toEqual([
      { forumId: 'a', count: 2, completed: true },
      { forumId: 'b', count: 1, completed: true },
    ]);
    expect(service.getStatus().running).toBe(false);
    bulk.mockRestore();
  });

  it('reports failure and re-enables backfill', async () => {
    fetcher.getLatestCommentFromForum.mockRejectedValue(new Error('boom'));

    service.start(24);
    await settle();
    await settle();

    const last = published[published.length - 1];
    expect(last.status).toBe('failed');
    expect(last.error).toBe('boom');
    expect(service.isRunning).toBe(false);
  });

  it('does not fail the backfill when kafka publishing fails', async () => {
    kafka.publishBackfillProgress.mockRejectedValue(new Error('kafka down'));
    releaseFetch();

    service.start(24);
    await settle();
    await settle();

    expect(service.getStatus().progress?.status).toBe('completed');
    expect(service.isRunning).toBe(false);
  });
});
