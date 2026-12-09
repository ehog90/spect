import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecentActiveUsersMessage } from '../../types/live-events.types.js';
import { ActiveUsersStore } from './active-users.store.js';
import { RecentActiveUsersService } from './recent-active-users.service.js';

const kafkaMock = vi.hoisted(() => ({
  producerConnect: vi.fn(async () => undefined),
  producerDisconnect: vi.fn(async () => undefined),
  send: vi.fn(async () => undefined),
  consumerConnect: vi.fn(async () => undefined),
  consumerDisconnect: vi.fn(async () => undefined),
  subscribe: vi.fn(async () => undefined),
  run: vi.fn(async () => undefined),
  commitOffsets: vi.fn(async () => undefined),
  readLatestSnapshot: vi.fn(async () => null),
}));

vi.mock('kafkajs', () => ({
  logLevel: { NOTHING: 0 },
  Kafka: class {
    producer() {
      return {
        connect: kafkaMock.producerConnect,
        disconnect: kafkaMock.producerDisconnect,
        send: kafkaMock.send,
      };
    }
    consumer() {
      return {
        connect: kafkaMock.consumerConnect,
        disconnect: kafkaMock.consumerDisconnect,
        subscribe: kafkaMock.subscribe,
        run: kafkaMock.run,
        commitOffsets: kafkaMock.commitOffsets,
      };
    }
  },
}));

vi.mock('../../kafka/read-latest-snapshot.js', () => ({
  readLatestSnapshot: kafkaMock.readLatestSnapshot,
}));

const NOW = Date.parse('2026-11-08T12:00:00.000Z');
const MINUTE = 60_000;

type CommentRunner = (payload: {
  partition: number;
  message: { offset: string; value: Buffer };
}) => Promise<void>;

function commentMessage(offset: number, forumId: string, userId: string) {
  const comment = {
    forumId,
    commentBody: {
      time: new Date(Date.now()).toISOString(),
      author: { userId },
    },
  };
  return {
    offset: String(offset),
    value: Buffer.from(JSON.stringify(comment)),
  };
}

function sentMessages(): RecentActiveUsersMessage[] {
  return kafkaMock.send.mock.calls.map(
    ([payload]) =>
      JSON.parse(
        (payload as { messages: Array<{ value: string }> }).messages[0].value,
      ) as RecentActiveUsersMessage,
  );
}

function createService() {
  const store = new ActiveUsersStore(15);
  const service = new RecentActiveUsersService(store);
  return { service, store };
}

async function startService(service: RecentActiveUsersService) {
  service.onModuleInit();
  await vi.advanceTimersByTimeAsync(0);
}

function commentRunner(): CommentRunner {
  return kafkaMock.run.mock.calls[0][0].eachMessage as CommentRunner;
}

describe('RecentActiveUsersService', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    vi.resetAllMocks();
    kafkaMock.readLatestSnapshot.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('publishes the state on the first sweep even when it is empty', async () => {
    const { service } = createService();
    await startService(service);

    expect(kafkaMock.send).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(MINUTE);

    expect(kafkaMock.send).toHaveBeenCalledTimes(1);
    expect(kafkaMock.send.mock.calls[0][0]).toMatchObject({
      topic: 'recent_active_users',
      messages: [{ key: 'recent_active_users' }],
    });
    expect(sentMessages()[0].forums).toEqual([]);
  });

  it('starts consuming comments without auto commit', async () => {
    const { service } = createService();
    await startService(service);

    expect(kafkaMock.subscribe).toHaveBeenCalledWith({
      topic: 'comments',
      fromBeginning: false,
    });
    expect(kafkaMock.run.mock.calls[0][0].autoCommit).toBe(false);
  });

  it('seeds the published state from the last snapshot after a restart', async () => {
    kafkaMock.readLatestSnapshot.mockResolvedValue({
      windowMinutes: 15,
      forums: [
        {
          forumId: 'f1',
          users: [
            {
              userId: 'u1',
              lastActiveAt: new Date(NOW - MINUTE).toISOString(),
            },
          ],
        },
      ],
      updatedAt: new Date(NOW - MINUTE).toISOString(),
    });
    const { service } = createService();
    await startService(service);
    await vi.advanceTimersByTimeAsync(MINUTE);

    expect(sentMessages()[0].forums).toEqual([
      {
        forumId: 'f1',
        users: [
          {
            userId: 'u1',
            lastActiveAt: new Date(NOW - MINUTE).toISOString(),
          },
        ],
      },
    ]);
  });

  it('retries seeding and does not consume comments until it succeeds', async () => {
    kafkaMock.readLatestSnapshot
      .mockRejectedValueOnce(new Error('broker down'))
      .mockResolvedValueOnce(null);
    const { service } = createService();
    await startService(service);

    expect(kafkaMock.run).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2000);

    expect(kafkaMock.readLatestSnapshot).toHaveBeenCalledTimes(2);
    expect(kafkaMock.run).toHaveBeenCalledTimes(1);
  });

  it('publishes a burst of comments once after the debounce', async () => {
    const { service } = createService();
    await startService(service);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(kafkaMock.send).toHaveBeenCalledTimes(1);

    const eachMessage = commentRunner();
    await eachMessage({ partition: 0, message: commentMessage(0, 'f1', 'u1') });
    await eachMessage({ partition: 0, message: commentMessage(1, 'f1', 'u2') });
    await eachMessage({ partition: 0, message: commentMessage(2, 'f2', 'u3') });
    expect(kafkaMock.send).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);

    expect(kafkaMock.send).toHaveBeenCalledTimes(2);
    const latest = sentMessages()[1];
    expect(latest.forums.map((forum) => forum.forumId)).toEqual(['f1', 'f2']);
    expect(latest.forums[0].users.map((user) => user.userId)).toEqual([
      'u1',
      'u2',
    ]);
  });

  it('commits comment offsets only after a successful publish', async () => {
    const { service } = createService();
    await startService(service);
    kafkaMock.send.mockRejectedValueOnce(new Error('send failed'));

    await commentRunner()({
      partition: 0,
      message: commentMessage(5, 'f1', 'u1'),
    });
    await vi.advanceTimersByTimeAsync(1000);

    expect(kafkaMock.send).toHaveBeenCalledTimes(1);
    expect(kafkaMock.commitOffsets).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(MINUTE);

    expect(kafkaMock.send).toHaveBeenCalledTimes(2);
    expect(kafkaMock.commitOffsets).toHaveBeenCalledWith([
      { topic: 'comments', partition: 0, offset: '6' },
    ]);
  });

  it('republishes when users age out of the window', async () => {
    const { service } = createService();
    await startService(service);
    await commentRunner()({
      partition: 0,
      message: commentMessage(0, 'f1', 'u1'),
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sentMessages().at(-1)?.forums[0].users).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(16 * MINUTE);

    expect(sentMessages().at(-1)?.forums).toEqual([]);
  });

  it('ignores comments without a forum or an author', async () => {
    const { service } = createService();
    await startService(service);
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(kafkaMock.send).toHaveBeenCalledTimes(1);

    const eachMessage = commentRunner();
    const time = new Date(Date.now()).toISOString();
    await eachMessage({
      partition: 0,
      message: {
        offset: '0',
        value: Buffer.from(
          JSON.stringify({ forumId: 'f1', commentBody: { time } }),
        ),
      },
    });
    await eachMessage({
      partition: 0,
      message: {
        offset: '1',
        value: Buffer.from(
          JSON.stringify({
            commentBody: { time, author: { userId: 'u1' } },
          }),
        ),
      },
    });
    await vi.advanceTimersByTimeAsync(1000);

    expect(kafkaMock.send).toHaveBeenCalledTimes(1);
  });

  it('stops sweeping and disconnects on shutdown', async () => {
    const { service } = createService();
    await startService(service);

    await service.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(5 * MINUTE);

    expect(kafkaMock.producerDisconnect).toHaveBeenCalledTimes(1);
    expect(kafkaMock.consumerDisconnect).toHaveBeenCalledTimes(1);
    expect(kafkaMock.send).not.toHaveBeenCalled();
  });
});
