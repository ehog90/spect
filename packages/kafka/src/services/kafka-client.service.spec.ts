import type { Kafka } from 'kafkajs';

import { consumerFactory, producerFactory } from '../testing/fakes';
import { KafkaClientService } from './kafka-client.service';

function fakeKafka() {
  const consumers = consumerFactory();
  const producers = producerFactory();
  const admin = {
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    fetchTopicOffsets: vi.fn(async () => [
      { partition: 0, low: '0', high: '3', offset: '3' },
      { partition: 1, low: '4', high: '4', offset: '4' },
    ]),
  };
  const kafka = {
    consumer: vi.fn(consumers.create),
    producer: vi.fn(producers.create),
    admin: () => admin,
  } as unknown as Kafka;
  return { kafka, consumers, producers, admin };
}

describe('KafkaClientService', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it('builds group ids from KAFKA_CONSUMER_GROUP_ID, then the default, then the client id', () => {
    const { kafka } = fakeKafka();
    delete process.env.KAFKA_CONSUMER_GROUP_ID;
    expect(
      new KafkaClientService({ clientId: 'client', kafka }).groupId('x'),
    ).toBe('client-x');
    expect(
      new KafkaClientService({
        clientId: 'client',
        defaultGroupId: 'base',
        kafka,
      }).groupId(),
    ).toBe('base');
    process.env.KAFKA_CONSUMER_GROUP_ID = 'from-env';
    expect(
      new KafkaClientService({ clientId: 'client', kafka }).groupId('x'),
    ).toBe('from-env-x');
  });

  it('refuses a second consumer on the same group', () => {
    const client = new KafkaClientService({
      clientId: 'client',
      kafka: fakeKafka().kafka,
    });
    const options = { groupId: 'g', topics: ['t'], eachMessage: vi.fn() };
    client.createConsumer(options);
    expect(() =>
      client.createConsumer({ ...options, topics: ['other'] }),
    ).toThrow('already used');
  });

  it('returns the last offset of every non-empty partition and disconnects the admin', async () => {
    const { kafka, admin } = fakeKafka();
    const client = new KafkaClientService({ clientId: 'client', kafka });

    expect(await client.fetchLastOffsets('topic')).toEqual(new Map([[0, 2n]]));
    expect(admin.disconnect).toHaveBeenCalledTimes(1);
  });

  it('reports healthy only when every producer is connected and every consumer runs', async () => {
    const { kafka, consumers } = fakeKafka();
    const client = new KafkaClientService({ clientId: 'client', kafka });
    const producer = client.createProducer({ name: 'p' });
    const consumer = client.createConsumer({
      groupId: 'g',
      topics: ['t'],
      eachMessage: vi.fn(),
    });
    expect(client.health().healthy).toBe(false);

    await producer.connect();
    await consumer.start();
    consumers.made[0].emit(consumers.made[0].events.GROUP_JOIN, {
      groupId: 'g',
      isLeader: true,
      duration: 1,
      memberAssignment: { t: [0] },
    });

    expect(client.health()).toEqual({
      healthy: true,
      producers: [{ name: 'p', connected: true }],
      consumers: [{ groupId: 'g', status: 'running' }],
    });
    await client.onApplicationShutdown();
  });

  it('stops the consumers before disconnecting the producers on shutdown', async () => {
    const { kafka, consumers, producers } = fakeKafka();
    const client = new KafkaClientService({ clientId: 'client', kafka });
    const order: string[] = [];
    await client.createProducer().connect();
    await client
      .createConsumer({ groupId: 'g', topics: ['t'], eachMessage: vi.fn() })
      .start();
    consumers.made[0].disconnect.mockImplementation(
      async () => void order.push('consumer'),
    );
    producers.made[0].disconnect.mockImplementation(
      async () => void order.push('producer'),
    );

    await client.onApplicationShutdown();

    expect(order).toEqual(['consumer', 'producer']);
  });
});
