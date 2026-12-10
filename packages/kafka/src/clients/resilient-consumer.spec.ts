import type { EachMessagePayload } from 'kafkajs';

import { consumerFactory } from '../testing/fakes';
import {
  ResilientConsumer,
  type ResilientConsumerOptions,
} from './resilient-consumer';

const backoff = { initialMs: 100, maxMs: 1_000, jitter: 0 };

function options(
  overrides: Partial<ResilientConsumerOptions> = {},
): ResilientConsumerOptions {
  return {
    groupId: 'group',
    topics: ['topic'],
    backoff,
    eachMessage: vi.fn(),
    ...overrides,
  };
}

function payload(offset = '0') {
  return {
    topic: 'topic',
    partition: 0,
    message: { offset, value: Buffer.from('{}') },
    heartbeat: vi.fn(async () => undefined),
    pause: vi.fn(),
  } as unknown as EachMessagePayload;
}

describe('ResilientConsumer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('connects, runs beforeRun, subscribes and runs', async () => {
    const factory = consumerFactory();
    const beforeRun = vi.fn(async () => undefined);
    const consumer = new ResilientConsumer(
      factory.create,
      options({ beforeRun, fromBeginning: true, autoCommit: false }),
    );

    await consumer.start();

    const [made] = factory.made;
    expect(made.config.groupId).toBe('group');
    expect(beforeRun).toHaveBeenCalledTimes(1);
    expect(made.subscribe).toHaveBeenCalledWith({
      topics: ['topic'],
      fromBeginning: true,
    });
    expect(made.run.mock.calls[0][0]).toMatchObject({ autoCommit: false });
    expect(consumer.status).toBe('connecting');

    made.emit(made.events.GROUP_JOIN, {
      groupId: 'group',
      isLeader: true,
      duration: 5,
      memberAssignment: { topic: [0] },
    });
    expect(consumer.status).toBe('running');
    await consumer.stop();
  });

  it('retries a failed start on a fresh consumer with backoff', async () => {
    const factory = consumerFactory((consumer, index) => {
      if (index < 2) consumer.connect.mockRejectedValueOnce(new Error('down'));
    });
    const consumer = new ResilientConsumer(factory.create, options());

    const started = consumer.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(factory.made).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(factory.made).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(200);
    await started;

    expect(factory.made).toHaveLength(3);
    expect(factory.made[2].run).toHaveBeenCalledTimes(1);
    expect(factory.made[0].disconnect).toHaveBeenCalled();
    await consumer.stop();
  });

  it('starts a fresh consumer after a crash kafkajs does not restart from', async () => {
    const factory = consumerFactory();
    const beforeRun = vi.fn(async () => undefined);
    const consumer = new ResilientConsumer(
      factory.create,
      options({ beforeRun }),
    );
    await consumer.start();

    factory.made[0].emit(factory.made[0].events.CRASH, {
      error: new Error('fatal'),
      groupId: 'group',
      restart: false,
    });
    await vi.advanceTimersByTimeAsync(100);

    expect(factory.made).toHaveLength(2);
    expect(factory.made[1].run).toHaveBeenCalledTimes(1);
    expect(beforeRun).toHaveBeenCalledTimes(2);
    await consumer.stop();
  });

  it('leaves a retriable crash to kafkajs, delaying its restart with the backoff', async () => {
    const factory = consumerFactory();
    const consumer = new ResilientConsumer(factory.create, options());
    await consumer.start();
    const restartOnFailure = factory.made[0].config.retry!.restartOnFailure!;

    factory.made[0].emit(factory.made[0].events.CRASH, {
      error: new Error('retriable'),
      groupId: 'group',
      restart: true,
    });
    let restart: boolean | undefined;
    void restartOnFailure(new Error('retriable')).then(
      (value) => (restart = value),
    );
    await vi.advanceTimersByTimeAsync(99);
    expect(restart).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(restart).toBe(true);
    expect(consumer.status).toBe('restarting');
    expect(factory.made).toHaveLength(1);
    await consumer.stop();
    await expect(restartOnFailure(new Error('retriable'))).resolves.toBe(false);
  });

  it('retries a failing handler and then skips the message', async () => {
    const eachMessage = vi.fn(async () => {
      throw new Error('bad message');
    });
    const factory = consumerFactory();
    const consumer = new ResilientConsumer(
      factory.create,
      options({ eachMessage }),
    );
    await consumer.start();
    const run = factory.made[0].run.mock.calls[0][0].eachMessage!;

    const handled = run(payload());
    await vi.advanceTimersByTimeAsync(500 + 1_000);
    await expect(handled).resolves.toBeUndefined();

    expect(eachMessage).toHaveBeenCalledTimes(3);
    await consumer.stop();
  });

  it('hands a message over again when the handler fails once', async () => {
    const eachMessage = vi
      .fn()
      .mockRejectedValueOnce(new Error('flaky'))
      .mockResolvedValue(undefined);
    const factory = consumerFactory();
    const consumer = new ResilientConsumer(
      factory.create,
      options({ eachMessage }),
    );
    await consumer.start();
    const message = payload();

    const handled = factory.made[0].run.mock.calls[0][0].eachMessage!(message);
    await vi.advanceTimersByTimeAsync(500);
    await handled;

    expect(eachMessage).toHaveBeenCalledTimes(2);
    expect(message.heartbeat).toHaveBeenCalledTimes(1);
    await consumer.stop();
  });

  it('stops restarting once stopped', async () => {
    const factory = consumerFactory((consumer) => {
      consumer.connect.mockRejectedValue(new Error('down'));
    });
    const consumer = new ResilientConsumer(factory.create, options());

    const started = consumer.start();
    await vi.advanceTimersByTimeAsync(0);
    await consumer.stop();
    await started;
    await vi.advanceTimersByTimeAsync(10_000);

    expect(factory.made).toHaveLength(1);
    expect(consumer.status).toBe('stopped');
  });

  it('disconnects a consumer whose connect finished after the stop', async () => {
    let finishConnect!: () => void;
    const factory = consumerFactory((consumer) => {
      consumer.connect.mockReturnValue(
        new Promise<undefined>(
          (resolve) => (finishConnect = () => resolve(undefined)),
        ),
      );
    });
    const consumer = new ResilientConsumer(factory.create, options());

    void consumer.start();
    await vi.advanceTimersByTimeAsync(0);
    await consumer.stop();
    finishConnect();
    await vi.advanceTimersByTimeAsync(0);

    expect(factory.made[0].subscribe).not.toHaveBeenCalled();
    expect(factory.made[0].disconnect).toHaveBeenCalledTimes(2);
  });

  it('commits offsets on the running consumer', async () => {
    const factory = consumerFactory();
    const consumer = new ResilientConsumer(
      factory.create,
      options({ autoCommit: false }),
    );
    await expect(consumer.commitOffsets([])).rejects.toThrow('not running');
    await consumer.start();

    const offsets = [{ topic: 'topic', partition: 0, offset: '5' }];
    await consumer.commitOffsets(offsets);

    expect(factory.made[0].commitOffsets).toHaveBeenCalledWith(offsets);
    await consumer.stop();
  });
});
