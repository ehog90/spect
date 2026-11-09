import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { UserManagerService } from '../../services/user-manager/user-manager.service';
import { UserManagerController } from './user-manager.controller';

describe('UserManagerController', () => {
  let controller: UserManagerController;
  let userManager: {
    updateOneUser: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    userManager = {
      updateOneUser: vi.fn().mockResolvedValue(undefined),
    };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserManagerController],
      providers: [
        { provide: UserFetcherService, useValue: {} },
        { provide: UserManagerService, useValue: userManager },
      ],
    }).compile();

    controller = module.get<UserManagerController>(UserManagerController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('updates one user through the user manager', async () => {
    await controller.updateOneUser('u1');

    expect(userManager.updateOneUser).toHaveBeenCalledWith('u1');
  });
});
