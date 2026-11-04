import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it } from 'vitest';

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
