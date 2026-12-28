import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeKafkaClient } from '../../test/fake-kafka-client.js';
import type { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { LiveThreadsMessage } from '../types/live-events.types.js';
import { LiveThreadsConsumerService } from './live-threads-consumer.service.js';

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
  let kafka: ReturnType<typeof createFakeKafkaClient>;
  let emitLiveThreads: ReturnType<typeof vi.fn>;
  let eachMessage: (payload: {
    partition: number;
    message: ReturnType<typeof kafkaMessage>;
  }) => Promise<void>;

  async function startService() {
    const service = new LiveThreadsConsumerService({
      emitLiveThreads,
    } as unknown as LiveEventsGateway, kafka.client);
    service.onModuleInit();
    await vi.waitFor(() => expect(kafka.consumers[0]?.started).toBe(true));
    eachMessage = kafka.consumers[0].options.eachMessage as never;
    return service;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    emitLiveThreads = vi.fn();
    kafka = createFakeKafkaClient();
  });

  it('reads only new messages, on a stable group without commits', async () => {
    await startService();

    expect(kafka.consumers[0].options).toMatchObject({
      groupId: 'spect-comment-stream-live-threads',
      fromBeginning: false,
      autoCommit: false,
    });
  });

  it('forwards every message', async () => {
    await startService();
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

  it('skips malformed messages', async () => {
    await startService();
    await eachMessage({ partition: 0, message: kafkaMessage(0, '{not json') });
    await eachMessage({
      partition: 0,
      message: kafkaMessage(1, snapshot('t1', '2026-11-01T10:00:00Z')),
    });

    expect(emitLiveThreads).toHaveBeenCalledTimes(1);
  });
});
