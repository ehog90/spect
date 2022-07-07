import { Test, TestingModule } from '@nestjs/testing';

import { DisqusFetcherService } from './disqus-fetcher.service';

describe('DisqusFetcherService', () => {
  let service: DisqusFetcherService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [DisqusFetcherService],
    }).compile();

    service = module.get<DisqusFetcherService>(DisqusFetcherService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
