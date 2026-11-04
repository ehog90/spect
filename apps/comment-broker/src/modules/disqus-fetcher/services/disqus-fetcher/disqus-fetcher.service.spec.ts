import { HttpService } from '@nestjs/axios';
import { Test, TestingModule } from '@nestjs/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { wait } from '../../../../utils/wait';
import { DisqusFetcherService } from './disqus-fetcher.service';

vi.mock('../../../../utils/wait', () => ({ wait: vi.fn() }));

describe('DisqusFetcherService', () => {
  let service: DisqusFetcherService;
  let httpGet: Mock;

  beforeEach(async () => {
    vi.clearAllMocks();
    httpGet = vi.fn();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DisqusFetcherService,
        { provide: HttpService, useValue: { get: httpGet } },
      ],
    }).compile();

    service = module.get<DisqusFetcherService>(DisqusFetcherService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('fetches threads from forums concurrently', async () => {
    const responses = [new Subject(), new Subject()];
    httpGet.mockImplementation(() => responses.shift());

    const result = service.getLatestThreadsForForums(
      ['forum-1', 'forum-2'],
      new Date(0),
    );

    expect(httpGet).toHaveBeenCalledTimes(2);

    const response = {
      status: 200,
      data: { response: [], cursor: { hasNext: false } },
    };
    for (const pendingResponse of httpGet.mock.results.map(
      (call) => call.value,
    )) {
      pendingResponse.next(response);
      pendingResponse.complete();
    }

    await expect(result).resolves.toEqual([]);
  });

  describe('getLatestCommentFromForum', () => {
    const page = (hasNext: boolean, next = 'next-cursor') => ({
      status: 200,
      data: {
        response: [],
        cursor: { hasNext, next, prev: null, more: hasNext, id: next },
      },
    });

    it('retries a failed later page with backoff and continues', async () => {
      httpGet
        .mockReturnValueOnce(of(page(true)))
        .mockReturnValueOnce(throwError(() => new Error('timeout')))
        .mockReturnValueOnce(of(page(false)));

      await expect(
        service.getLatestCommentFromForum('forum', new Date(0)),
      ).resolves.toEqual([]);

      expect(httpGet).toHaveBeenCalledTimes(3);
      expect(wait).toHaveBeenCalledTimes(1);
      expect(wait).toHaveBeenCalledWith(1000);
    });

    it('retries a failed first page', async () => {
      httpGet
        .mockReturnValueOnce(throwError(() => new Error('timeout')))
        .mockReturnValueOnce(of(page(false)));

      await service.getLatestCommentFromForum('forum', new Date(0));

      expect(httpGet).toHaveBeenCalledTimes(2);
    });

    it('gives up after repeated failures instead of looping forever', async () => {
      httpGet
        .mockReturnValueOnce(of(page(true)))
        .mockReturnValue(throwError(() => new Error('timeout')));

      await expect(
        service.getLatestCommentFromForum('forum', new Date(0)),
      ).resolves.toEqual([]);

      expect(httpGet).toHaveBeenCalledTimes(4);
      expect(wait).toHaveBeenNthCalledWith(1, 1000);
      expect(wait).toHaveBeenNthCalledWith(2, 2000);
    });
  });
});
