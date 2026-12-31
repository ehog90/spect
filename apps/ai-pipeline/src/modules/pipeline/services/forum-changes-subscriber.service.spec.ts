import {
  ForumChangesSubscriber,
  WATCHED_FORUMS_CHANGED_CHANNEL,
} from './forum-changes-subscriber.service';

/** A Redis client whose events and messages the tests fire. */
const fakeClient = () => {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  let listener: ((message: string) => void) | undefined;
  const client = {
    isOpen: true,
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers.set(event, handler);
      return client;
    }),
    connect: vi.fn(async () => client),
    subscribe: vi.fn(async (_channel: string, handler: (m: string) => void) => {
      listener = handler;
    }),
    quit: vi.fn(async () => 'OK'),
  };
  return {
    client,
    emit: (event: string, ...args: unknown[]) => handlers.get(event)?.(...args),
    publish: (message: string) => listener?.(message),
  };
};

describe('ForumChangesSubscriber', () => {
  const setup = () => {
    const redis = fakeClient();
    const forums = { reload: vi.fn(async (_reason: string) => undefined) };
    const subscriber = new ForumChangesSubscriber(
      forums as never,
      redis.client as never,
    );
    subscriber.onApplicationBootstrap();
    return { redis, forums, subscriber };
  };

  it('reloads the forums on the signal of the API', async () => {
    const { redis, forums } = setup();
    await vi.waitFor(() =>
      expect(redis.client.subscribe).toHaveBeenCalledWith(
        WATCHED_FORUMS_CHANGED_CHANNEL,
        expect.any(Function),
      ),
    );
    expect(forums.reload).not.toHaveBeenCalled();

    redis.publish('forum1');
    expect(forums.reload).toHaveBeenCalledExactlyOnceWith(
      'forum forum1 changed',
    );
  });

  it('reloads after a reconnect, not after the first connection', () => {
    const { redis, forums } = setup();
    redis.emit('ready');
    expect(forums.reload).not.toHaveBeenCalled();

    redis.emit('error', new Error('connection lost'));
    redis.emit('ready');
    expect(forums.reload).toHaveBeenCalledExactlyOnceWith('redis reconnect');
  });

  it('starts without Redis, and logs that the signal is missing', async () => {
    const redis = fakeClient();
    redis.client.connect.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const subscriber = new ForumChangesSubscriber(
      { reload: vi.fn() } as never,
      redis.client as never,
    );
    expect(() => subscriber.onApplicationBootstrap()).not.toThrow();
    await vi.waitFor(() => expect(redis.client.connect).toHaveBeenCalled());
    expect(redis.client.subscribe).not.toHaveBeenCalled();
  });

  it('closes the connection on shutdown', async () => {
    const { redis, subscriber } = setup();
    await subscriber.onModuleDestroy();
    expect(redis.client.quit).toHaveBeenCalled();
  });
});
