import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { BackfillController } from './backfill.controller';

describe('BackfillController', () => {
  let controller: BackfillController;
  const dao = {
    getActiveWatchedForums: jest.fn().mockResolvedValue([]),
    getLatestComments: jest.fn().mockReturnValue({
      cursor: () => ({
        async *[Symbol.asyncIterator]() {},
      }),
    }),
  };
  const redisCacheService = {
    commentExpirationTimeoutSec: 7 * 24 * 60 * 60,
    commentCacheWindowStart: jest.fn(() => new Date(0)),
    cacheCommentKeysFrom: jest.fn().mockResolvedValue(0),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BackfillController],
      providers: [
        { provide: DaoService, useValue: dao },
        { provide: DisqusFetcherService, useValue: {} },
        {
          provide: CommentManagerService,
          useValue: { bulkAddComments: jest.fn() },
        },
        { provide: RedisCacheService, useValue: redisCacheService },
      ],
    }).compile();

    controller = module.get<BackfillController>(BackfillController);
  });

  it('clamps lookback to the comment cache window and warns', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    const status = await controller.backfillForHours(500 as unknown as number);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('clamping'));
    const lookbackMs =
      status.startTime.getTime() - status.earliestTime.getTime();
    expect(lookbackMs).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000 + 1000);
    warn.mockRestore();
  });

  it('keeps the requested lookback when it fits the window', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    const status = await controller.backfillForHours(24);

    expect(warn).not.toHaveBeenCalled();
    const lookbackMs =
      status.startTime.getTime() - status.earliestTime.getTime();
    expect(lookbackMs).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000 - 1000);
    expect(lookbackMs).toBeLessThanOrEqual(24 * 60 * 60 * 1000 + 1000);
    warn.mockRestore();
  });

  it('prefills the cache once from the cache window start', async () => {
    await controller.backfillForHours(24);

    expect(redisCacheService.cacheCommentKeysFrom).toHaveBeenCalledTimes(1);
    expect(dao.getLatestComments).toHaveBeenCalledWith(new Date(0));
  });
});
