import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { BackfillProgressMessage } from '../types/live-events.types.js';
import { BackfillProgressConsumerService } from './backfill-progress-consumer.service.js';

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

function progress(
  status: BackfillProgressMessage['status'],
  updatedAt: string,
): BackfillProgressMessage {
  return {
    backfillId: 'b1',
    status,
    hours: 24,
    startedAt: '2026-11-01T09:00:00Z',
    earliestTime: '2026-10-31T09:00:00Z',
    updatedAt,
    finishedAt: null,
    forumsTotal: 2,
    forumsCompleted: 0,
    totalComments: 0,
    forums: [],
    error: null,
  };
}

function kafkaMessage(offset: number, value: BackfillProgressMessage | string) {
  return {
    offset: String(offset),
    value: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)),
  };
}

describe('BackfillProgressConsumerService', () => {
  let emitBackfillProgress: ReturnType<typeof vi.fn>;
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
    const service = new BackfillProgressConsumerService({
      emitBackfillProgress,
    } as unknown as LiveEventsGateway);
    service.onModuleInit();
    await vi.waitFor(() => expect(kafkaMock.run).toHaveBeenCalled());
    eachMessage = kafkaMock.run.mock.calls[0][0].eachMessage;
    return service;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    emitBackfillProgress = vi.fn();
    kafkaMock.run.mockResolvedValue(undefined);
  });

  it('holds messages back until the partition reaches its high watermark', async () => {
    await startService([{ partition: 0, low: '0', high: '3' }]);

    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, progress('started', '2026-11-01T10:00:00Z')),
    });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, progress('in_progress', '2026-11-01T10:01:00Z')),
    });
    expect(emitBackfillProgress).not.toHaveBeenCalled();

    await eachMessage({
      partition: 0,
      message: kafkaMessage(2, progress('completed', '2026-11-01T10:02:00Z')),
    });
    expect(emitBackfillProgress).toHaveBeenCalledTimes(1);
    expect(emitBackfillProgress.mock.calls[0][0].status).toBe('completed');
  });

  it('forwards every message once caught up', async () => {
    await startService([{ partition: 0, low: '0', high: '1' }]);
    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, progress('started', '2026-11-01T10:00:00Z')),
    });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, progress('in_progress', '2026-11-01T10:01:00Z')),
    });

    expect(emitBackfillProgress).toHaveBeenCalledTimes(2);
    expect(emitBackfillProgress.mock.calls[1][0].status).toBe('in_progress');
  });

  it('is ready immediately when the topic is empty', async () => {
    await startService([{ partition: 0, low: '0', high: '0' }]);
    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, progress('started', '2026-11-01T10:00:00Z')),
    });

    expect(emitBackfillProgress).toHaveBeenCalledTimes(1);
  });

  it('skips malformed messages without stalling catch-up', async () => {
    await startService([{ partition: 0, low: '0', high: '2' }]);
    await eachMessage({ partition: 0, message: kafkaMessage(0, '{not json') });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, progress('started', '2026-11-01T10:00:00Z')),
    });

    expect(emitBackfillProgress).toHaveBeenCalledTimes(1);
  });
});
