import { HttpService } from '@nestjs/axios';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserBlockerService } from './user-blocker.service';

describe('UserBlockerService', () => {
  const post = vi.fn(() => of({ data: { code: 0, response: {} } }));
  let service: UserBlockerService;

  beforeEach(() => {
    service = new UserBlockerService({ post } as unknown as HttpService);
    post.mockClear();
    vi.stubEnv('REGOR_DISQUS_API_KEY', 'key');
    vi.stubEnv('REGOR_DISQUS_API_SECRET', 'secret');
    vi.stubEnv('REGOR_DISQUS_ACCESS_TOKEN', 'token');
  });

  afterEach(() => vi.unstubAllEnvs());

  it('sends the credential loaded at module init', async () => {
    service.onModuleInit();
    vi.stubEnv('REGOR_DISQUS_API_KEY', 'changed');

    await service.blockUser('42');

    expect(post).toHaveBeenCalledWith(
      expect.stringContaining('users/block/create.json'),
      'api_key=key&api_secret=secret&access_token=token&user=42',
      expect.anything(),
    );
  });

  it('does not call Disqus when the credential is incomplete', async () => {
    vi.stubEnv('REGOR_DISQUS_API_SECRET', '');
    service.onModuleInit();

    await expect(service.blockUser('42')).rejects.toThrow(
      'REGOR_DISQUS_API_SECRET',
    );
    expect(post).not.toHaveBeenCalled();
  });
});
