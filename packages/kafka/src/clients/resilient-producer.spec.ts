import { producerFactory } from '../testing/fakes';
import { KafkaUnavailableError, ResilientProducer } from './resilient-producer';

const backoff = { initialMs: 100, maxMs: 1_000, jitter: 0 };

describe('ResilientProducer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('retries the connection with exponential backoff until it succeeds', async () => {
    const factory = producerFactory((producer) => {
      producer.connect
        .mockRejectedValueOnce(new Error('down'))
        .mockRejectedValueOnce(new Error('down'));
    });
    const producer = new ResilientProducer(factory.create, { backoff });

    const connected = producer.connect();
    await vi.advanceTimersByTimeAsync(99);
    expect(factory.made[0].connect).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(factory.made[0].connect).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(200);
    await connected;

    expect(factory.made[0].connect).toHaveBeenCalledTimes(3);
    expect(producer.isConnected).toBe(true);
  });

  it('waits for the connection before sending', async () => {
    const factory = producerFactory((producer) => {
      producer.connect.mockRejectedValueOnce(new Error('down'));
    });
    const producer = new ResilientProducer(factory.create, { backoff });

    const sent = producer.sendJson('topic', { a: 1 }, 'key');
    await vi.advanceTimersByTimeAsync(100);
    await sent;

    expect(factory.made[0].send).toHaveBeenCalledWith({
      topic: 'topic',
      messages: [{ key: 'key', value: '{"a":1}' }],
    });
  });

  it('fails a send when no connection is made in time, and keeps connecting', async () => {
    const factory = producerFactory((producer) => {
      producer.connect.mockRejectedValue(new Error('down'));
    });
    const producer = new ResilientProducer(factory.create, {
      backoff,
      connectTimeoutMs: 500,
    });

    const sent = producer.sendJson('topic', {});
    const assertion = expect(sent).rejects.toThrow(KafkaUnavailableError);
    await vi.advanceTimersByTimeAsync(500);
    await assertion;

    const attempts = factory.made[0].connect.mock.calls.length;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(factory.made[0].connect.mock.calls.length).toBeGreaterThan(attempts);
    await producer.disconnect();
  });

  it('reconnects on a fresh producer and resends when the producer was disconnected', async () => {
    const factory = producerFactory((producer, index) => {
      if (index === 0) {
        producer.send.mockRejectedValueOnce(
          new Error('The producer is disconnected'),
        );
      }
    });
    const producer = new ResilientProducer(factory.create, { backoff });
    await producer.connect();

    await producer.sendJson('topic', { a: 1 });

    expect(factory.made).toHaveLength(2);
    expect(factory.made[1].connect).toHaveBeenCalledTimes(1);
    expect(factory.made[1].send).toHaveBeenCalledTimes(1);
  });

  it('does not resend on other errors', async () => {
    const factory = producerFactory((producer) => {
      producer.send.mockRejectedValueOnce(new Error('message too large'));
    });
    const producer = new ResilientProducer(factory.create, { backoff });
    await producer.connect();

    await expect(producer.sendJson('topic', {})).rejects.toThrow(
      'message too large',
    );
    expect(factory.made).toHaveLength(1);
  });

  it('reconnects in the background after an unexpected disconnect', async () => {
    const factory = producerFactory();
    const producer = new ResilientProducer(factory.create, { backoff });
    await producer.connect();

    factory.made[0].emit(factory.made[0].events.DISCONNECT, {});
    expect(producer.isConnected).toBe(false);
    await vi.advanceTimersByTimeAsync(0);

    expect(factory.made).toHaveLength(2);
    expect(producer.isConnected).toBe(true);
  });

  it('stops connecting once disconnected', async () => {
    const factory = producerFactory((producer) => {
      producer.connect.mockRejectedValue(new Error('down'));
    });
    const producer = new ResilientProducer(factory.create, { backoff });

    const connected = producer.connect();
    const assertion = expect(connected).rejects.toThrow(KafkaUnavailableError);
    await vi.advanceTimersByTimeAsync(0);
    await producer.disconnect();
    await assertion;

    const attempts = factory.made[0].connect.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(factory.made[0].connect.mock.calls.length).toBe(attempts);
    await expect(producer.sendJson('topic', {})).rejects.toThrow(
      KafkaUnavailableError,
    );
  });
});
