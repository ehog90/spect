import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RefreshUserCacheCommand } from '../../commands/refresh-user-cache.command';
import { SetUserLabelCommand } from '../../commands/set-user-label.command';
import { FindFlagbottedUsersQuery } from '../../queries/find-flagbotted-users.query';
import { FindUsersByLabelQuery } from '../../queries/find-users-by-label.query';
import { UserModerationController } from './user-moderation.controller';

describe('UserModerationController', () => {
  let app: NestFastifyApplication;
  let baseUrl: string;
  const commandBus = { execute: vi.fn() };
  const queryBus = { execute: vi.fn() };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UserModerationController],
      providers: [
        { provide: CommandBus, useValue: commandBus },
        { provide: QueryBus, useValue: queryBus },
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
      { logger: false },
    );
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    vi.clearAllMocks();
    await app.close();
  });

  it('returns 404 with an empty body and skips the cache refresh when the user is missing', async () => {
    commandBus.execute.mockResolvedValue(null);

    const res = await fetch(`${baseUrl}/users/1/label?label=Mod`, {
      method: 'PUT',
    });

    expect(res.status).toBe(404);
    expect(await res.text()).toBe('');
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
    expect(commandBus.execute.mock.calls[0][0]).toBeInstanceOf(
      SetUserLabelCommand,
    );
  });

  it('returns 400 without dispatching when the label query parameter is missing', async () => {
    const res = await fetch(`${baseUrl}/users/1/label`, { method: 'PUT' });

    expect(res.status).toBe(400);
    expect(commandBus.execute).not.toHaveBeenCalled();
  });

  it('refreshes the cache and returns the mapped user with 200 on success', async () => {
    const user = {
      userId: '1',
      names: { d: 'Name', u: 'name' },
      status: 'ALIVE',
      blocked: false,
    };
    commandBus.execute.mockResolvedValueOnce(user).mockResolvedValueOnce(null);

    const res = await fetch(`${baseUrl}/users/1/custom-name`, {
      method: 'DELETE',
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({ userId: '1', blocked: false, flagbot: false });
    expect(body.benchmark).toBeNull();
    expect(commandBus.execute.mock.calls[1][0]).toBeInstanceOf(
      RefreshUserCacheCommand,
    );
  });

  it('dispatches the label query with the excluded user id', async () => {
    queryBus.execute.mockResolvedValue([]);

    const res = await fetch(`${baseUrl}/users/labels/Mod?excludedUserId=2`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(queryBus.execute.mock.calls[0][0]).toBeInstanceOf(
      FindUsersByLabelQuery,
    );
    expect(queryBus.execute.mock.calls[0][0].excludedUserId).toBe('2');
  });

  it('returns only the flagbotted user ids', async () => {
    queryBus.execute.mockResolvedValue(['3', '7']);

    const res = await fetch(`${baseUrl}/users/flagbotted`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(['3', '7']);
    expect(queryBus.execute.mock.calls[0][0]).toBeInstanceOf(
      FindFlagbottedUsersQuery,
    );
  });
});
