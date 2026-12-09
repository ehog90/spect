import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AddRobotCommand } from '../../commands/add-robot.command';
import { RobotController } from './robot.controller';

describe('RobotController', () => {
  let app: NestFastifyApplication;
  let baseUrl: string;
  const commandBus = { execute: vi.fn() };
  const queryBus = { execute: vi.fn() };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [RobotController],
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

  it('maps the stored access token to accessToken and drops the document id', async () => {
    queryBus.execute.mockResolvedValueOnce([
      {
        _id: 'x',
        apiKey: 'k1',
        at: 'token1',
        secret: 's1',
        notes: 'Robot 1',
      },
    ]);

    const res = await fetch(`${baseUrl}/robots`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { apiKey: 'k1', accessToken: 'token1', secret: 's1', notes: 'Robot 1' },
    ]);
  });

  it('stores omitted query parameters as null and answers 204 with no body', async () => {
    const res = await fetch(`${baseUrl}/robots?apiKey=k1`, { method: 'POST' });

    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(commandBus.execute.mock.calls[0][0]).toEqual(
      new AddRobotCommand('k1', null, null, null),
    );
  });
});
