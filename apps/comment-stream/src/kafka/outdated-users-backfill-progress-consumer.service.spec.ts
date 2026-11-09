import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { OutdatedUsersBackfillProgressMessage } from '../types/live-events.types.js';
import { OutdatedUsersBackfillProgressConsumerService } from './outdated-users-backfill-progress-consumer.service.js';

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

function progressMessage(
  status: OutdatedUsersBackfillProgressMessage['status'],
  processed: number,
  updatedAtTime: string = '2026-11-09T06:00:01.000Z',
): OutdatedUsersBackfillProgressMessage {
  return {
    startedAt: '2026-11-09T06:00:01.000Z',
    status,
    total: 250,
    processed,
    updated: Math.min(processed, 240),
    failed: Math.max(0, processed - 240),
    updatedAt: updatedAtTime,
  };
}

function kafkaMessage(offset: number, value: OutdatedUsersBackfillProgressMessage | string) {
  return {
    offset: String(offset),
    value: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)),
  };
}

describe('OutdatedUsersBackfillProgressConsumerService', () => {
  let emitOutdatedUsersBackfillProgress: ReturnType<typeof vi.fn>;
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
    const service = new OutdatedUsersBackfillProgressConsumerService({
      emitOutdatedUsersBackfillProgress,
    } as unknown as LiveEventsGateway);
    service.onModuleInit();
    await vi.waitFor(() => expect(kafkaMock.run).toHaveBeenCalled());
    eachMessage = kafkaMock.run.mock.calls[0][0].eachMessage;
    return service;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    emitOutdatedUsersBackfillProgress = vi.fn();
    kafkaMock.run.mockResolvedValue(undefined);
  });

  it('holds messages back until the partition reaches its high watermark', async () => {
    await startService([{ partition: 0, low: '0', high: '3' }]);

    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, progressMessage('started', 0, '2026-11-09T06:00:01.000Z')),
    });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, progressMessage('in_progress', 100, '2026-11-09T06:01:00.000Z')),
    });
    expect(emitOutdatedUsersBackfillProgress).not.toHaveBeenCalled();

    await eachMessage({
      partition: 0,
      message: kafkaMessage(2, progressMessage('completed', 250, '2026-11-09T06:02:00.000Z')),
    });
    expect(emitOutdatedUsersBackfillProgress).toHaveBeenCalledTimes(1);
    expect(emitOutdatedUsersBackfillProgress.mock.calls[0][0].status).toBe('completed');
  });

  it('forwards a counting message whose total is still null', async () => {
    await startService([{ partition: 0, low: '0', high: '1' }]);
    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, { ...progressMessage('counting', 0, '2026-11-09T06:00:00.000Z'), total: null }),
    });

    expect(emitOutdatedUsersBackfillProgress).toHaveBeenCalledTimes(1);
    expect(emitOutdatedUsersBackfillProgress.mock.calls[0][0].status).toBe('counting');
    expect(emitOutdatedUsersBackfillProgress.mock.calls[0][0].total).toBeNull();
  });

  it('forwards every message once caught up', async () => {
    await startService([{ partition: 0, low: '0', high: '1' }]);
    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, progressMessage('started', 0, '2026-11-09T06:00:01.000Z')),
    });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, progressMessage('in_progress', 100, '2026-11-09T06:01:00.000Z')),
    });

    expect(emitOutdatedUsersBackfillProgress).toHaveBeenCalledTimes(2);
    expect(emitOutdatedUsersBackfillProgress.mock.calls[1][0].status).toBe('in_progress');
  });

  it('is ready immediately when the topic is empty', async () => {
    await startService([{ partition: 0, low: '0', high: '0' }]);
    await eachMessage({
      partition: 0,
      message: kafkaMessage(0, progressMessage('started', 0, '2026-11-09T06:00:01.000Z')),
    });

    expect(emitOutdatedUsersBackfillProgress).toHaveBeenCalledTimes(1);
  });

  it('skips malformed messages without stalling catch-up', async () => {
    await startService([{ partition: 0, low: '0', high: '2' }]);
    await eachMessage({ partition: 0, message: kafkaMessage(0, '{not json') });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, progressMessage('started', 0, '2026-11-09T06:00:01.000Z')),
    });

    expect(emitOutdatedUsersBackfillProgress).toHaveBeenCalledTimes(1);
  });
});
