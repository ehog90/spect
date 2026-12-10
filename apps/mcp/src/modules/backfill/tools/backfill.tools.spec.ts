import { ArgumentError } from '../../../common/errors/mcp-errors';
import { BackfillTools, CHECK_OUTDATED_USERS_TOPIC } from './backfill.tools';
import type { CommentBrokerClient } from '../services/comment-broker-client.service';
import { KafkaMessagingService } from '../services/kafka-messaging.service';

const producer = {
  connect: vi.fn(async () => undefined),
  send: vi.fn(async () => []),
  disconnect: vi.fn(async () => undefined),
};

vi.mock('kafkajs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('kafkajs')>();
  return {
    ...actual,
    Kafka: vi.fn(function Kafka() {
      return { producer: () => producer };
    }),
  };
});

describe('KafkaMessagingService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('publishes JSON without a key, connecting once on the first message', async () => {
    const kafka = new KafkaMessagingService();
    expect(await kafka.publish('topic', { hours: 24 })).toBe(true);
    expect(await kafka.publish('topic', { hours: 48 })).toBe(true);
    expect(producer.connect).toHaveBeenCalledOnce();
    expect(producer.send).toHaveBeenNthCalledWith(1, {
      topic: 'topic',
      messages: [{ value: '{"hours":24}' }],
    });
  });

  it('returns false when the message is not delivered, and reconnects the next time', async () => {
    const kafka = new KafkaMessagingService();
    producer.send.mockRejectedValueOnce(new Error('no broker'));
    expect(await kafka.publish('topic', {})).toBe(false);
    expect(await kafka.publish('topic', {})).toBe(true);
    expect(producer.connect).toHaveBeenCalledTimes(2);
  });
});

describe('start_user_backfill', () => {
  const broker = {} as CommentBrokerClient;

  it('publishes the hours and the request time to check_outdated_users', async () => {
    const publish = vi.fn(async () => true);
    const tools = new BackfillTools(
      { publish } as unknown as KafkaMessagingService,
      broker,
    );
    const result = await tools.startUserBackfill({ hours: 24 });
    expect(publish).toHaveBeenCalledWith(CHECK_OUTDATED_USERS_TOPIC, result);
    expect(CHECK_OUTDATED_USERS_TOPIC).toBe('check_outdated_users');
    expect(result.hours).toBe(24);
    expect(Number.isNaN(Date.parse(result.requestedAt))).toBe(false);
  });

  it('reports a message Kafka did not accept', async () => {
    const tools = new BackfillTools(
      { publish: async () => false } as unknown as KafkaMessagingService,
      broker,
    );
    await expect(tools.startUserBackfill({ hours: 24 })).rejects.toThrow(
      'The backfill could not be started: the request was not delivered to Kafka.',
    );
  });

  it.each([0, 8761])('rejects %d hours', async (hours) => {
    const publish = vi.fn(async () => true);
    const tools = new BackfillTools(
      { publish } as unknown as KafkaMessagingService,
      broker,
    );
    await expect(tools.startUserBackfill({ hours })).rejects.toThrow(
      ArgumentError,
    );
    expect(publish).not.toHaveBeenCalled();
  });
});
