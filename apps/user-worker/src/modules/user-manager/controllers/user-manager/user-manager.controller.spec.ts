import { Test, TestingModule } from '@nestjs/testing';

import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { UserManagerController } from './user-manager.controller';

describe('UserManagerController', () => {
  let controller: UserManagerController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserManagerController],
      providers: [
        { provide: UserFetcherService, useValue: {} },
        { provide: DaoService, useValue: {} },
        { provide: RedisCacheService, useValue: {} },
      ],
    }).compile();

    controller = module.get<UserManagerController>(UserManagerController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
