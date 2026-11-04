import { Test, TestingModule } from '@nestjs/testing';

import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { CacheController } from './cache.controller';

describe('CacheController', () => {
  let controller: CacheController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CacheController],
      providers: [{ provide: RedisCacheService, useValue: {} }],
    }).compile();

    controller = module.get<CacheController>(CacheController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
