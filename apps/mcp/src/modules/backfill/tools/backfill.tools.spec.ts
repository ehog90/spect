import type { KafkaClientService } from '@ehog90/spect-kafka';
import { ArgumentError } from '../../../common/errors/mcp-errors';
import { BackfillTools, CHECK_OUTDATED_USERS_TOPIC } from './backfill.tools';
import type { CommentBrokerClient } from '../services/comment-broker-client.service';
import { KafkaMessagingService } from '../services/kafka-messaging.service';

const producer = { sendJson: vi.fn(async () => []) };
const kafkaClient = {
  createProducer: vi.fn(() => producer),
} as unknown as KafkaClientService;

describe('KafkaMessagingService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('publishes JSON without a key on a producer that fails fast', async () => {
    const kafka = new KafkaMessagingService(kafkaClient);
    expect(await kafka.publish('topic', { hours: 24 })).toBe(true);
    expect(kafkaClient.createProducer).toHaveBeenCalledWith({
      name: 'mcp',
      connectTimeoutMs: 5_000,
    });
    expect(producer.sendJson).toHaveBeenCalledWith('topic', { hours: 24 });
  });

  it('returns false when the message is not delivered', async () => {
    const kafka = new KafkaMessagingService(kafkaClient);
    producer.sendJson.mockRejectedValueOnce(new Error('no broker'));
    expect(await kafka.publish('topic', {})).toBe(false);
    expect(await kafka.publish('topic', {})).toBe(true);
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
