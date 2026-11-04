import { Test, TestingModule } from '@nestjs/testing';

import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from './redis-cache.service';

describe('CacheBuilderService', () => {
  let service: RedisCacheService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RedisCacheService, { provide: DaoService, useValue: {} }],
    }).compile();

    service = module.get<RedisCacheService>(RedisCacheService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
