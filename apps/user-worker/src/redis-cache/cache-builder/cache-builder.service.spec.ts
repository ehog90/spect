import { Test, TestingModule } from '@nestjs/testing';
import { CacheBuilderService } from './cache-builder.service';

describe('CacheBuilderService', () => {
  let service: CacheBuilderService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CacheBuilderService],
    }).compile();

    service = module.get<CacheBuilderService>(CacheBuilderService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
