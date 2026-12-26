import { Test, TestingModule } from '@nestjs/testing';
import type { Mock } from 'vitest';

import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { ThreadDataService } from '../../../mongo/services/thread-data.service';
import { WatchedForumDataService } from '../../../mongo/services/watched-forum-data.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { LiveStream } from '../../live-stream';
import { InternetTestService } from '../internet-test/internet-test.service';
import { LiveThreadsDistributorService } from '../live-threads/live-threads-distributor.service';
import { LiveStreamService } from './live-stream.service';

vi.mock('moment', async () => ({
  __esModule: true,
  default: (await vi.importActual<{ default: unknown }>('moment')).default,
}));

describe('LiveStreamService', () => {
  let service: LiveStreamService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LiveStreamService,
        { provide: RedisCacheService, useValue: {} },
        { provide: ThreadDataService, useValue: {} },
        { provide: WatchedForumDataService, useValue: {} },
        { provide: DisqusFetcherService, useValue: {} },
        { provide: CommentManagerService, useValue: {} },
        { provide: InternetTestService, useValue: {} },
        { provide: LiveThreadsDistributorService, useValue: {} },
      ],
    }).compile();

    service = module.get<LiveStreamService>(LiveStreamService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});

describe('LiveStreamService stream limit', () => {
  const originalMaxThreads = process.env.LIVE_STREAM_MAX_THREADS;
  let services: LiveStreamService[];
  let distribute: Mock;
  let saveStreamingTimeWindows: Mock;

  const flushPromises = () => new Promise((resolve) => setImmediate(resolve));

  function createService(
    latestThreads: { id: string; forum: string; createdAt: Date }[] = [],
    threadStats = new Map<string, Record<string, { c?: number; v?: number }>>(),
  ) {
    const service = new LiveStreamService(
      {
        addThreadsToCache: vi.fn().mockResolvedValue(undefined),
        getActiveThreads: vi.fn().mockResolvedValue([]),
      } as unknown as RedisCacheService,
      {
        getThreadStats: vi.fn().mockResolvedValue(threadStats),
        saveStreamingTimeWindows,
      } as unknown as ThreadDataService,
      {
        getActiveWatchedForums: vi
          .fn()
          .mockResolvedValue([{ disqusId: 'forum' }]),
      } as unknown as WatchedForumDataService,
      {
        getLatestThreadsForForums: vi.fn().mockResolvedValue(latestThreads),
      } as unknown as DisqusFetcherService,
      {} as CommentManagerService,
      {} as InternetTestService,
      { distribute } as unknown as LiveThreadsDistributorService,
    );
    services.push(service);
    return service;
  }

  beforeEach(() => {
    services = [];
    distribute = vi.fn().mockResolvedValue(undefined);
    saveStreamingTimeWindows = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(LiveStream.prototype, 'start').mockResolvedValue(undefined);
  });

  afterEach(async () => {
    for (const service of services) {
      await service.onModuleDestroy();
    }
    vi.restoreAllMocks();
    if (originalMaxThreads === undefined) {
      delete process.env.LIVE_STREAM_MAX_THREADS;
    } else {
      process.env.LIVE_STREAM_MAX_THREADS = originalMaxThreads;
    }
  });

  it('starts streams up to the limit and rejects the rest', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '2';
    const service = createService();
    await flushPromises();

    const results = await Promise.all([
      service.ensureLiveStream('a', 'forum'),
      service.ensureLiveStream('b', 'forum'),
      service.ensureLiveStream('c', 'forum'),
    ]);

    expect(results.filter(Boolean)).toHaveLength(2);
    expect(service.streamStore.size).toBe(2);
    expect(LiveStream.prototype.start).toHaveBeenCalledTimes(2);
  });

  it('starts a new stream once a slot is freed', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '1';
    const service = createService();
    await flushPromises();

    await service.ensureLiveStream('a', 'forum');
    expect(await service.ensureLiveStream('b', 'forum')).toBeUndefined();

    service.streamStore.removeStream('a');
    expect(await service.ensureLiveStream('b', 'forum')).toBeDefined();
  });

  it('records the time windows of removed and running streams', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.mocked(LiveStream.prototype.start).mockImplementation(async function (
        this: LiveStream,
      ) {
        this.connectedAt = new Date();
        this.working = true;
      });
      const service = createService();
      await flushPromises();
      const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));

      vi.setSystemTime(at(0));
      await service.ensureLiveStream('a', 'forum');
      await service.ensureLiveStream('b', 'forum');
      vi.setSystemTime(at(5));
      service.streamStore.removeStream('a');
      vi.setSystemTime(at(9));
      await service.onModuleDestroy();

      expect(saveStreamingTimeWindows).toHaveBeenLastCalledWith([
        { threadId: 'a', from: at(0), to: at(5) },
        { threadId: 'b', from: at(0), to: at(9) },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to 100 when the env var is not a positive integer', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = 'not-a-number';
    const service = createService();
    await flushPromises();

    const results = await Promise.all(
      Array.from({ length: 101 }, (_, i) =>
        service.ensureLiveStream(`thread-${i}`, 'forum'),
      ),
    );

    expect(results.filter(Boolean)).toHaveLength(100);
  });

  it('starts the most recent threads on startup', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '2';
    const service = createService([
      { id: 'oldest', forum: 'forum', createdAt: new Date('2026-01-01') },
      { id: 'newest', forum: 'forum', createdAt: new Date('2026-01-03') },
      { id: 'middle', forum: 'forum', createdAt: new Date('2026-01-02') },
    ]);
    await flushPromises();

    const startedIds = service.streamStore.streamInfo
      .map((s) => s.threadId)
      .sort();
    expect(startedIds).toEqual(['middle', 'newest']);
  });

  it('starts the most active threads on startup, ahead of newer quiet ones', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '2';
    const bucket = String(Date.now() - 5 * 60 * 1000);
    const service = createService(
      [
        { id: 'busy-old', forum: 'forum', createdAt: new Date('2026-01-01') },
        { id: 'quiet-new', forum: 'forum', createdAt: new Date('2026-01-03') },
        { id: 'busy-mid', forum: 'forum', createdAt: new Date('2026-01-02') },
      ],
      new Map([
        ['busy-old', { [bucket]: { c: 40 } }],
        ['busy-mid', { [bucket]: { c: 10, v: 20 } }],
      ]),
    );
    await flushPromises();

    const startedIds = service.streamStore.streamInfo
      .map((s) => s.threadId)
      .sort();
    expect(startedIds).toEqual(['busy-mid', 'busy-old']);
  });

  it('evicts the least active stream for a clearly more active thread', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '2';
    const bucket = String(Date.now() - 5 * 60 * 1000);
    const service = createService(
      [
        { id: 'busy', forum: 'forum', createdAt: new Date('2026-01-01') },
        { id: 'quiet', forum: 'forum', createdAt: new Date('2026-01-03') },
      ],
      new Map([['busy', { [bucket]: { c: 20 } }]]),
    );
    await flushPromises();

    // the stats cache is refreshed by the scheduler tick; seed it the way a tick would
    (service as any).threadStats.set('busier', { [bucket]: { c: 60 } });
    const started = await service.ensureLiveStream(
      'busier',
      'forum',
      undefined,
      new Date('2026-01-02'),
    );

    expect(started).toBeDefined();
    expect(
      service.streamStore
        .getStreams()
        .map((s) => s.threadId)
        .sort(),
    ).toEqual(['busier', 'busy']);
  });

  it('evicts the oldest stream when a newer thread arrives and the limit is full', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '2';
    const service = createService();
    await flushPromises();

    await service.ensureLiveStream(
      'a',
      'forum',
      undefined,
      new Date('2026-01-01'),
    );
    await service.ensureLiveStream(
      'b',
      'forum',
      undefined,
      new Date('2026-01-02'),
    );
    const newer = await service.ensureLiveStream(
      'c',
      'forum',
      undefined,
      new Date('2026-01-03'),
    );

    expect(newer).toBeDefined();
    expect(
      service.streamStore
        .getStreams()
        .map((s) => s.threadId)
        .sort(),
    ).toEqual(['b', 'c']);
  });

  it('does not evict for a thread older than the oldest stream', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '2';
    const service = createService();
    await flushPromises();

    await service.ensureLiveStream(
      'a',
      'forum',
      undefined,
      new Date('2026-01-02'),
    );
    await service.ensureLiveStream(
      'b',
      'forum',
      undefined,
      new Date('2026-01-03'),
    );
    const older = await service.ensureLiveStream(
      'c',
      'forum',
      undefined,
      new Date('2026-01-01'),
    );

    expect(older).toBeUndefined();
    expect(
      service.streamStore
        .getStreams()
        .map((s) => s.threadId)
        .sort(),
    ).toEqual(['a', 'b']);
  });

  it('does not evict for a thread without a creation date', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '1';
    const service = createService();
    await flushPromises();

    await service.ensureLiveStream(
      'a',
      'forum',
      undefined,
      new Date('2026-01-01'),
    );

    expect(await service.ensureLiveStream('b', 'forum')).toBeUndefined();
    expect(service.streamStore.isStreamInStore('a')).toBe(true);
  });

  it('distributes the live threads once initialized', async () => {
    process.env.LIVE_STREAM_MAX_THREADS = '2';
    createService([
      { id: 'a', forum: 'forum', createdAt: new Date('2026-01-01') },
    ]);
    await flushPromises();

    expect(distribute).toHaveBeenCalledWith([
      { threadId: 'a', forumId: 'forum' },
    ]);
  });

  it('distributes debounced store changes', async () => {
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'Date',
      ],
    });
    try {
      const service = createService();
      await flushPromises();
      distribute.mockClear();

      await service.ensureLiveStream('a', 'forum');
      await service.ensureLiveStream('b', 'forum');
      service.streamStore.removeStream('a');
      expect(distribute).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1000);
      expect(distribute).toHaveBeenCalledTimes(1);
      expect(distribute).toHaveBeenCalledWith([
        { threadId: 'b', forumId: 'forum' },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('distributes an empty set on shutdown', async () => {
    const service = createService();
    await flushPromises();
    await service.ensureLiveStream('a', 'forum');
    distribute.mockClear();

    await service.onModuleDestroy();

    expect(distribute).toHaveBeenCalledTimes(1);
    expect(distribute).toHaveBeenCalledWith([]);
  });
});
