import { Test, TestingModule } from '@nestjs/testing';

import { InternetTestService } from './internet-test.service';

describe('InternetTestService', () => {
  let service: InternetTestService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [InternetTestService],
    }).compile();

    service = module.get<InternetTestService>(InternetTestService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
