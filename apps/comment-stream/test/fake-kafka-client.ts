import type {
  KafkaClientService,
  ResilientConsumerOptions,
} from '@ehog90/spect-kafka';
import { vi } from 'vitest';

export type FakeConsumer = {
  options: ResilientConsumerOptions;
  started: boolean;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  commitOffsets: ReturnType<typeof vi.fn>;
};

export type FakeProducer = {
  connect: ReturnType<typeof vi.fn>;
  sendJson: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
};

/** A KafkaClientService whose consumers run `beforeRun` on start and hand their `eachMessage` to the test. */
export function createFakeKafkaClient() {
  const consumers: FakeConsumer[] = [];
  const producers: FakeProducer[] = [];
  const fetchLastOffsets = vi.fn(async () => new Map<number, bigint>());

  const client = {
    kafka: {},
    groupId: (suffix?: string) =>
      suffix ? `spect-comment-stream-${suffix}` : 'spect-comment-stream',
    fetchLastOffsets,
    createConsumer: vi.fn((options: ResilientConsumerOptions) => {
      const consumer: FakeConsumer = {
        options,
        started: false,
        start: vi.fn(async () => {
          await options.beforeRun?.();
          consumer.started = true;
        }),
        stop: vi.fn(async () => undefined),
        commitOffsets: vi.fn(async () => undefined),
      };
      consumers.push(consumer);
      return consumer;
    }),
    createProducer: vi.fn(() => {
      const producer: FakeProducer = {
        connect: vi.fn(async () => undefined),
        sendJson: vi.fn(async () => []),
        disconnect: vi.fn(async () => undefined),
      };
      producers.push(producer);
      return producer;
    }),
  };

  return {
    client: client as unknown as KafkaClientService,
    consumers,
    producers,
    fetchLastOffsets,
  };
}

/** What KafkaClientService.fetchLastOffsets returns for these topic offsets. */
export function lastOffsets(
  offsets: Array<{ partition: number; low: string; high: string }>,
): Map<number, bigint> {
  const last = new Map<number, bigint>();
  for (const { partition, low, high } of offsets) {
    if (BigInt(high) > BigInt(low)) last.set(partition, BigInt(high) - 1n);
  }
  return last;
}
