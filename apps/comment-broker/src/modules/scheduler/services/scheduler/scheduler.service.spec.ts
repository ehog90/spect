import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { SchedulerService } from './scheduler.service';

describe('SchedulerService', () => {
  let service: SchedulerService;
  const daoService = {
    getActiveWatchedForums: vi
      .fn()
      .mockResolvedValue([{ name: 'forum', disqusId: 'forum-id' }]),
    getLatestComments: vi.fn().mockReturnValue({
      cursor: () => ({
        async *[Symbol.asyncIterator]() {
          yield { comment: { disqusId: 'cached-comment-id' } };
        },
      }),
    }),
  };
  const disqusFetcherService = {
    getLatestCommentFromForum: vi
      .fn()
      .mockResolvedValue([{ id: 'comment-id' }]),
  };
  const commentManager = { addCommentFromRest: vi.fn() };
  const redisCacheService = {
    cacheCommentKeysFrom: vi.fn(
      async (comments: AsyncIterable<{ comment: { disqusId: string } }>) => {
        const streamed: unknown[] = [];
        for await (const comment of comments) {
          streamed.push(comment);
        }
        return streamed.length;
      },
    ),
    commentCacheWindowStart: vi.fn(
      () => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    ),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulerService,
        { provide: DaoService, useValue: daoService },
        { provide: DisqusFetcherService, useValue: disqusFetcherService },
        { provide: CommentManagerService, useValue: commentManager },
        { provide: RedisCacheService, useValue: redisCacheService },
      ],
    }).compile();

    service = module.get<SchedulerService>(SchedulerService);
  });

  it('warms the cache before immediately polling active forums', async () => {
    await service.onModuleInit();

    expect(daoService.getLatestComments).toHaveBeenCalledWith(
      redisCacheService.commentCacheWindowStart.mock.results[0].value,
    );
    expect(redisCacheService.cacheCommentKeysFrom).toHaveBeenCalledTimes(1);
    expect(disqusFetcherService.getLatestCommentFromForum).toHaveBeenCalledWith(
      'forum-id',
      expect.any(Date),
    );
    expect(
      redisCacheService.cacheCommentKeysFrom.mock.invocationCallOrder[0],
    ).toBeLessThan(
      disqusFetcherService.getLatestCommentFromForum.mock
        .invocationCallOrder[0],
    );
    expect(commentManager.addCommentFromRest).toHaveBeenCalledWith({
      id: 'comment-id',
    });
  });
});
