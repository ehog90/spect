import { Test, TestingModule } from '@nestjs/testing';

import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { SchedulerService } from './scheduler.service';

describe('SchedulerService', () => {
  let service: SchedulerService;
  const daoService = {
    getActiveWatchedForums: jest
      .fn()
      .mockResolvedValue([{ name: 'forum', disqusId: 'forum-id' }]),
    getLatestComments: jest.fn().mockReturnValue({
      cursor: () => ({
        async *[Symbol.asyncIterator]() {
          yield { comment: { disqusId: 'cached-comment-id' } };
        },
      }),
    }),
  };
  const disqusFetcherService = {
    getLatestCommentFromForum: jest
      .fn()
      .mockResolvedValue([{ id: 'comment-id' }]),
  };
  const commentManager = { addCommentFromRest: jest.fn() };
  const redisCacheService = { addCommentKeyToCache: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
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

    expect(daoService.getLatestComments).toHaveBeenCalled();
    expect(redisCacheService.addCommentKeyToCache).toHaveBeenCalledWith(
      'cached-comment-id',
    );
    expect(disqusFetcherService.getLatestCommentFromForum).toHaveBeenCalledWith(
      'forum-id',
      expect.any(Date),
    );
    expect(
      redisCacheService.addCommentKeyToCache.mock.invocationCallOrder[0],
    ).toBeLessThan(
      disqusFetcherService.getLatestCommentFromForum.mock
        .invocationCallOrder[0],
    );
    expect(commentManager.addCommentFromRest).toHaveBeenCalledWith({
      id: 'comment-id',
    });
  });
});
