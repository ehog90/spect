import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeKafkaClient } from '../../test/fake-kafka-client.js';
import type { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import { CommentConsumerService } from './comment-consumer.service.js';

type Runner = (payload: {
  topic: string;
  message: { offset: string; value: Buffer | null };
}) => Promise<void> | void;

describe('CommentConsumerService', () => {
  let kafka: ReturnType<typeof createFakeKafkaClient>;
  let gateway: Record<string, ReturnType<typeof vi.fn>>;
  let eachMessage: Runner;

  beforeEach(() => {
    kafka = createFakeKafkaClient();
    gateway = {
      emitComment: vi.fn(),
      emitSavedMedia: vi.fn(),
      emitVote: vi.fn(),
      emitTick: vi.fn(),
      emitRegoring: vi.fn(),
    };
    const service = new CommentConsumerService(
      gateway as unknown as LiveEventsGateway,
      kafka.client,
    );
    service.onModuleInit();
    eachMessage = kafka.consumers[0].options.eachMessage as unknown as Runner;
  });

  it('consumes every live topic on the base group from the latest offset', () => {
    expect(kafka.consumers[0].start).toHaveBeenCalledTimes(1);
    expect(kafka.consumers[0].options).toMatchObject({
      groupId: 'spect-comment-stream',
      topics: ['comments', 'saved_media', 'ticks', 'votes', 'regorings'],
      fromBeginning: false,
    });
  });

  it('routes each topic to its gateway event', async () => {
    const value = Buffer.from(JSON.stringify({ id: 1 }));
    await eachMessage({ topic: 'comments', message: { offset: '0', value } });
    await eachMessage({ topic: 'votes', message: { offset: '1', value } });
    await eachMessage({ topic: 'regorings', message: { offset: '2', value } });

    expect(gateway.emitComment).toHaveBeenCalledWith({ id: 1 });
    expect(gateway.emitVote).toHaveBeenCalledWith({ id: 1 });
    expect(gateway.emitRegoring).toHaveBeenCalledWith({ id: 1 });
  });

  it('skips tombstones and malformed messages instead of throwing', async () => {
    await eachMessage({
      topic: 'comments',
      message: { offset: '0', value: null },
    });
    await eachMessage({
      topic: 'comments',
      message: { offset: '1', value: Buffer.from('{not json') },
    });

    expect(gateway.emitComment).not.toHaveBeenCalled();
  });
});
