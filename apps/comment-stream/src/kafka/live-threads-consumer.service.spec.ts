import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { LiveThreadsMessage } from '../types/live-events.types.js';
import { LiveThreadsConsumerService } from './live-threads-consumer.service.js';

const kafkaMock = vi.hoisted(() => ({
  run: vi.fn(),
  fetchTopicOffsets: vi.fn(),
}));

vi.mock('kafkajs', () => ({
  logLevel: { NOTHING: 0 },
  Kafka: class {
    consumer() {
      return {
        connect: vi.fn(async () => {}),
        disconnect: vi.fn(async () => {}),
        subscribe: vi.fn(async () => {}),
        run: kafkaMock.run,
      };
    }
    admin() {
      return {
        connect: vi.fn(async () => {}),
        disconnect: vi.fn(async () => {}),
        fetchTopicOffsets: kafkaMock.fetchTopicOffsets,
      };
    }
  },
}));

function snapshot(threadId: string, updatedAt: string): LiveThreadsMessage {
  return {
    threads: [{ threadId, forumId: 'forum' }],
    added: [threadId],
    removed: [],
    updatedAt,
  };
}

function kafkaMessage(offset: number, value: LiveThreadsMessage | string) {
  return {
    offset: String(offset),
    value: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)),
  };
}

describe('LiveThreadsConsumerService', () => {
  let emitLiveThreads: ReturnType<typeof vi.fn>;
  let eachMessage: (payload: {
    partition: number;
    message: ReturnType<typeof kafkaMessage>;
  }) => Promise<void>;

  async function startService(
    offsets: Array<{ partition: number; low: string; high: string }>,
  ) {
    kafkaMock.fetchTopicOffsets.mockResolvedValue(
      offsets.map((o) => ({ ...o, offset: o.high })),
    );
    const service = new LiveThreadsConsumerService({
      emitLiveThreads,
    } as unknown as LiveEventsGateway);
    service.onModuleInit();
    await vi.waitFor(() => expect(kafkaMock.run).toHaveBeenCalled());
    eachMessage = kafkaMock.run.mock.calls[0][0].eachMessage;
    return service;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    emitLiveThreads = vi.fn();
    kafkaMock.run.mockResolvedValue(undefined);
  });

  it('holds messages back until the partition reaches its high watermark', async () => {
    await startService([{ partition: 0, low: '0', high: '3' }]);

    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, snapshot('t1', '2026-11-01T10:00:00Z')),
    });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, snapshot('t2', '2026-11-01T10:01:00Z')),
    });
    expect(emitLiveThreads).not.toHaveBeenCalled();

    await eachMessage({
      partition: 0,
      message: kafkaMessage(2, snapshot('t3', '2026-11-01T10:02:00Z')),
    });
    expect(emitLiveThreads).toHaveBeenCalledTimes(1);
    expect(emitLiveThreads.mock.calls[0][0].added).toEqual(['t3']);
  });

  it('forwards every message once caught up', async () => {
    await startService([{ partition: 0, low: '0', high: '1' }]);
    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, snapshot('t1', '2026-11-01T10:00:00Z')),
    });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, snapshot('t2', '2026-11-01T10:01:00Z')),
    });

    expect(emitLiveThreads).toHaveBeenCalledTimes(2);
    expect(emitLiveThreads.mock.calls[1][0].added).toEqual(['t2']);
  });

  it('is ready immediately when the topic is empty', async () => {
    await startService([{ partition: 0, low: '0', high: '0' }]);
    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, snapshot('t1', '2026-11-01T10:00:00Z')),
    });

    expect(emitLiveThreads).toHaveBeenCalledTimes(1);
  });

  it('skips malformed messages without stalling catch-up', async () => {
    await startService([{ partition: 0, low: '0', high: '2' }]);
    await eachMessage({ partition: 0, message: kafkaMessage(0, '{not json') });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, snapshot('t1', '2026-11-01T10:00:00Z')),
    });

    expect(emitLiveThreads).toHaveBeenCalledTimes(1);
  });
});
