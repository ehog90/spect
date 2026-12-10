import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeKafkaClient, lastOffsets } from '../../test/fake-kafka-client.js';
import type { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { BackfillProgressMessage } from '../types/live-events.types.js';
import { BackfillProgressConsumerService } from './backfill-progress-consumer.service.js';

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
  let kafka: ReturnType<typeof createFakeKafkaClient>;
  let emitBackfillProgress: ReturnType<typeof vi.fn>;
  let eachMessage: (payload: {
    partition: number;
    message: ReturnType<typeof kafkaMessage>;
  }) => Promise<void>;

  async function startService(
    offsets: Array<{ partition: number; low: string; high: string }>,
  ) {
    kafka.fetchLastOffsets.mockResolvedValue(lastOffsets(offsets));
    const service = new BackfillProgressConsumerService({
      emitBackfillProgress,
    } as unknown as LiveEventsGateway, kafka.client);
    service.onModuleInit();
    await vi.waitFor(() => expect(kafka.consumers[0]?.started).toBe(true));
    eachMessage = kafka.consumers[0].options.eachMessage as never;
    return service;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    emitBackfillProgress = vi.fn();
    kafka = createFakeKafkaClient();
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
