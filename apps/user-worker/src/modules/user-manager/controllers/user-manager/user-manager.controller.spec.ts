import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { UserManagerService } from '../../services/user-manager/user-manager.service';
import { UserManagerController } from './user-manager.controller';

describe('UserManagerController', () => {
  let controller: UserManagerController;
  let userManager: {
    startOutdatedUsersCheck: ReturnType<typeof vi.fn>;
    updateOneUser: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    userManager = {
      startOutdatedUsersCheck: vi.fn().mockResolvedValue(true),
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

  it('starts an outdated users check for the requested hours', async () => {
    await expect(controller.triggerOutdatedUsersCheck(12)).resolves.toEqual({
      status: 'started',
      hours: 12,
    });
    expect(userManager.startOutdatedUsersCheck).toHaveBeenCalledWith(12);
  });

  it('rejects hours below 1 without starting a check', async () => {
    await expect(controller.triggerOutdatedUsersCheck(0)).rejects.toThrow(
      BadRequestException,
    );
    expect(userManager.startOutdatedUsersCheck).not.toHaveBeenCalled();
  });

  it('returns a conflict when a check is already running', async () => {
    userManager.startOutdatedUsersCheck.mockResolvedValueOnce(false);

    await expect(controller.triggerOutdatedUsersCheck(24)).rejects.toThrow(
      ConflictException,
    );
  });
});
