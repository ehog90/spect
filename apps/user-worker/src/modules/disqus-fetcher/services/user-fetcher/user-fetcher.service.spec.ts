import { HttpService } from '@nestjs/axios';
import { Test, TestingModule } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserFetcherService } from './user-fetcher.service';

const NOT_FOUND_BODY = {
  code: 2,
  response: "Invalid argument, 'user': Unable to find user '3347967746'",
};

const httpError = (status: number, data: unknown) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data },
  });

describe('UserFetcherService', () => {
  let service: UserFetcherService;
  let get: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.useFakeTimers();
    get = vi.fn();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserFetcherService,
        { provide: HttpService, useValue: { get } },
      ],
    }).compile();

    service = module.get<UserFetcherService>(UserFetcherService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns the user when Disqus responds with code 0', async () => {
    get.mockReturnValueOnce(
      of({
        status: 200,
        data: { code: 0, response: { id: '334796774', username: 'kiskate' } },
      }),
    );

    await expect(service.getUserInfo('334796774')).resolves.toEqual([
      'ALIVE',
      { id: '334796774', username: 'kiskate' },
    ]);
  });

  it('marks the user DELETED when Disqus reports it cannot be found', async () => {
    get.mockReturnValueOnce(throwError(() => httpError(400, NOT_FOUND_BODY)));

    await expect(service.getUserInfo('3347967746')).resolves.toEqual([
      'DELETED',
      null,
    ]);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('marks the user DELETED when the not-found message arrives with HTTP 200', async () => {
    get.mockReturnValueOnce(of({ status: 200, data: NOT_FOUND_BODY }));

    await expect(service.getUserInfo('3347967746')).resolves.toEqual([
      'DELETED',
      null,
    ]);
  });

  it('retries transient server errors and returns the user once one succeeds', async () => {
    get
      .mockReturnValueOnce(
        throwError(() => httpError(503, 'Service Unavailable')),
      )
      .mockReturnValueOnce(
        of({ status: 200, data: { code: 0, response: { id: '1' } } }),
      );

    const result = service.getUserInfo('1');
    await vi.runAllTimersAsync();

    await expect(result).resolves.toEqual(['ALIVE', { id: '1' }]);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('retries rate limiting', async () => {
    get
      .mockReturnValueOnce(
        throwError(() => httpError(429, 'Too Many Requests')),
      )
      .mockReturnValueOnce(
        of({ status: 200, data: { code: 0, response: { id: '1' } } }),
      );

    const result = service.getUserInfo('1');
    await vi.runAllTimersAsync();

    await expect(result).resolves.toEqual(['ALIVE', { id: '1' }]);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('gives up after repeated network timeouts instead of marking the user', async () => {
    get.mockImplementation(() =>
      throwError(() => new Error('timeout of 10000ms exceeded')),
    );

    const result = service.getUserInfo('1');
    const assertion = expect(result).rejects.toThrow(
      'timeout of 10000ms exceeded',
    );
    await vi.runAllTimersAsync();

    await assertion;
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('does not retry or mark the user DELETED for other client errors', async () => {
    get.mockReturnValueOnce(
      throwError(() =>
        httpError(403, { code: 3, response: 'Invalid API key' }),
      ),
    );

    await expect(service.getUserInfo('1')).rejects.toThrow('Invalid API key');
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('throws on an unexpected success body instead of guessing a status', async () => {
    get.mockReturnValueOnce(
      of({ status: 200, data: { code: 5, response: 'Something odd' } }),
    );

    await expect(service.getUserInfo('1')).rejects.toThrow('Something odd');
    expect(get).toHaveBeenCalledTimes(1);
  });
});
