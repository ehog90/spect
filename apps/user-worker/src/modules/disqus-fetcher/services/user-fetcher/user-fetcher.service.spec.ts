import { HttpService } from '@nestjs/axios';
import { Test, TestingModule } from '@nestjs/testing';

import { UserFetcherService } from './user-fetcher.service';

describe('UserFetcherService', () => {
  let service: UserFetcherService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [UserFetcherService, { provide: HttpService, useValue: {} }],
    }).compile();

    service = module.get<UserFetcherService>(UserFetcherService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
