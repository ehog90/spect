import { HttpService } from '@nestjs/axios';
import { Test, TestingModule } from '@nestjs/testing';
import { Subject } from 'rxjs';

import { DisqusFetcherService } from './disqus-fetcher.service';

describe('DisqusFetcherService', () => {
  let service: DisqusFetcherService;
  let httpGet: jest.Mock;

  beforeEach(async () => {
    httpGet = jest.fn();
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
});
