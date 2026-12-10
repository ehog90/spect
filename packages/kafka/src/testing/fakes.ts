import type {
  Consumer,
  ConsumerConfig,
  ConsumerRunConfig,
  Producer,
} from 'kafkajs';
import { vi } from 'vitest';

type Listener = (event: { payload: any }) => void;

function eventTarget<E extends Record<string, string>>(events: E) {
  const listeners = new Map<string, Listener[]>();
  return {
    events,
    on: vi.fn((event: string, listener: Listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
      return () => undefined;
    }),
    emit(event: string, payload: unknown) {
      for (const listener of listeners.get(event) ?? []) listener({ payload });
    },
  };
}

export type FakeConsumer = ReturnType<typeof fakeConsumer>;

export function fakeConsumer(config: ConsumerConfig) {
  return {
    config,
    ...eventTarget({
      CRASH: 'consumer.crash',
      GROUP_JOIN: 'consumer.group_join',
      REBALANCING: 'consumer.rebalancing',
    }),
    connect: vi.fn(async () => undefined),
    subscribe: vi.fn(async () => undefined),
    run: vi.fn(async (_config: ConsumerRunConfig) => undefined),
    disconnect: vi.fn(async () => undefined),
    commitOffsets: vi.fn(async () => undefined),
  };
}

/** A consumer factory that records every consumer it makes; `configure` runs on each before it is returned. */
export function consumerFactory(
  configure?: (consumer: FakeConsumer, index: number) => void,
) {
  const made: FakeConsumer[] = [];
  const create = (config: ConsumerConfig) => {
    const consumer = fakeConsumer(config);
    configure?.(consumer, made.length);
    made.push(consumer);
    return consumer as unknown as Consumer;
  };
  return { create, made };
}

export type FakeProducer = ReturnType<typeof fakeProducer>;

export function fakeProducer() {
  return {
    ...eventTarget({ DISCONNECT: 'producer.disconnect' }),
    connect: vi.fn(async () => undefined),
    send: vi.fn(async () => [] as unknown[]),
    disconnect: vi.fn(async () => undefined),
  };
}

export function producerFactory(
  configure?: (producer: FakeProducer, index: number) => void,
) {
  const made: FakeProducer[] = [];
  const create = () => {
    const producer = fakeProducer();
    configure?.(producer, made.length);
    made.push(producer);
    return producer as unknown as Producer;
  };
  return { create, made };
}
