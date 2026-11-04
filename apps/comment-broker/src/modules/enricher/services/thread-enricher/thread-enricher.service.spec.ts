import { DisqusComment, ThreadBody } from '@ehog90/spect-entities';
import type { Mock } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { ThreadEnricherService } from './thread-enricher.service';

describe('ThreadEnricherService', () => {
  let service: ThreadEnricherService;
  let fetcher: {
    getThreadInfo: Mock;
    extractThreadDescription: Mock;
  };
  let cache: {
    isThreadInfoInCache: Mock;
    getThreadInfoFromCache: Mock;
    addThreadInfoToCache: Mock;
  };

  const restThread = (id: string) =>
    ({ id, link: `https://example.com/${id}` }) as any;

  beforeEach(() => {
    fetcher = {
      getThreadInfo: vi.fn(async (id: string) => restThread(id)),
      extractThreadDescription: vi.fn(async () => 'description'),
    };
    cache = {
      isThreadInfoInCache: vi.fn(async () => false),
      getThreadInfoFromCache: vi.fn(),
      addThreadInfoToCache: vi.fn(async () => undefined),
    };
    vi.spyOn(ThreadBody, 'fromRestThread').mockImplementation(
      (thread: any) => ({ threadId: thread.id }) as any,
    );

    service = new ThreadEnricherService(
      fetcher as unknown as DisqusFetcherService,
      cache as unknown as RedisCacheService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('enrichCommentWithThreadInfo', () => {
    it('serves the thread from cache on a hit without calling Disqus', async () => {
      cache.isThreadInfoInCache.mockResolvedValue(true);
      cache.getThreadInfoFromCache.mockResolvedValue(restThread('t1'));
      const comment = {
        threadBody: { threadId: 't1' },
      } as unknown as DisqusComment;

      await service.enrichCommentWithThreadInfo(comment);

      expect(fetcher.getThreadInfo).not.toHaveBeenCalled();
      expect(cache.addThreadInfoToCache).not.toHaveBeenCalled();
      expect(comment.threadBody).toEqual({ threadId: 't1' });
    });

    it('fetches from Disqus on a miss and writes the result back to cache', async () => {
      const comment = {
        threadBody: { threadId: 't2' },
      } as unknown as DisqusComment;

      await service.enrichCommentWithThreadInfo(comment);

      expect(fetcher.getThreadInfo).toHaveBeenCalledWith('t2');
      expect(fetcher.extractThreadDescription).toHaveBeenCalledWith(
        't2',
        'https://example.com/t2',
      );
      expect(cache.addThreadInfoToCache).toHaveBeenCalledWith(
        't2',
        expect.objectContaining({ id: 't2', message: 'description' }),
      );
      expect(comment.threadBody).toEqual({ threadId: 't2' });
    });

    it('keeps the comment unchanged when the fetch fails', async () => {
      fetcher.getThreadInfo.mockRejectedValue(new Error('boom'));
      const original = { threadId: 't3' };
      const comment = { threadBody: original } as unknown as DisqusComment;

      await expect(
        service.enrichCommentWithThreadInfo(comment),
      ).resolves.toBeUndefined();

      expect(comment.threadBody).toBe(original);
    });
  });

  describe('warmThreadInfo', () => {
    it('fetches each distinct thread once and ignores empty IDs', async () => {
      await service.warmThreadInfo(['a', 'b', 'a', '', 'c']);

      const fetchedIds = fetcher.getThreadInfo.mock.calls.map(([id]) => id);
      expect(fetchedIds.sort()).toEqual(['a', 'b', 'c']);
    });

    it('continues warming remaining threads when one fails', async () => {
      fetcher.getThreadInfo.mockImplementation(async (id: string) => {
        if (id === 'bad') throw new Error('boom');
        return restThread(id);
      });

      await expect(
        service.warmThreadInfo(['bad', 'good']),
      ).resolves.toBeUndefined();

      expect(cache.addThreadInfoToCache).toHaveBeenCalledWith(
        'good',
        expect.anything(),
      );
    });
  });
});
