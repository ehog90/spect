import Anthropic from '@anthropic-ai/sdk';
import type { ResilientConsumerOptions } from '@ehog90/spect-kafka';

import { BatchResultsConsumer } from './batch-results-consumer.service';
import { BatchSubmitter } from './batch-submitter.service';

/** The parts of KafkaClientService the services use; the handler of the created consumer is called by the tests. */
const fakeKafka = () => {
  const consumer = { start: vi.fn(), stop: vi.fn(), commitOffsets: vi.fn() };
  const producer = { connect: vi.fn(async () => undefined), sendJson: vi.fn() };
  let options: ResilientConsumerOptions;
  return {
    consumer,
    producer,
    client: {
      groupId: (suffix?: string) => (suffix ? `g-${suffix}` : 'g'),
      createProducer: () => producer,
      createConsumer: (created: ResilientConsumerOptions) => {
        options = created;
        return consumer;
      },
    },
    deliver: (offset: string, value: unknown) =>
      options.eachMessage({
        partition: 1,
        message: { offset, value: Buffer.from(JSON.stringify(value)) },
        heartbeat: async () => undefined,
      } as never),
  };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const geolocation = { name: 'geolocation' };
const other = { name: 'other' };

describe('BatchSubmitter', () => {
  const setup = (batchProcessing = true) => {
    const kafka = fakeKafka();
    const create = vi.fn(async () => ({ id: 'batch1' }));
    const warmCache = vi.fn(async (_step: unknown) => undefined);
    const submitter = new BatchSubmitter(
      { beta: { messages: { batches: { create } } } } as never,
      kafka.client as never,
      // The message is the comment to run, or null for one to skip. Its steps come back as the same objects, as the
      // pipeline gives them.
      {
        toRun: async (comment: { steps: { name: string }[] } | null) =>
          comment && {
            ...comment,
            steps: comment.steps.map((step) =>
              step.name === geolocation.name ? geolocation : other,
            ),
          },
      } as never,
      {
        request: (step: { name: string }, text: string) => ({
          step: step.name,
          text,
        }),
        warmCache,
      } as never,
      { batchProcessing } as never,
    );
    submitter.onApplicationBootstrap();
    return { kafka, create, warmCache, submitter };
  };

  it('sends the collected comments in one batch and commits them after it', async () => {
    const { kafka, create, warmCache, submitter } = setup();
    expect(kafka.producer.connect).toHaveBeenCalled();
    await kafka.deliver('5', {
      commentId: '1',
      text: 'egy',
      steps: [geolocation, other],
    });
    await kafka.deliver('6', null);
    await kafka.deliver('7', {
      commentId: '2',
      text: 'kettő',
      steps: [geolocation],
    });
    await kafka.deliver('8', {
      commentId: '1',
      text: 'egy',
      steps: [geolocation],
    });
    expect(create).not.toHaveBeenCalled();
    expect(kafka.consumer.commitOffsets).not.toHaveBeenCalled();

    await submitter.submit();
    // Once per step in the batch, before it.
    expect(warmCache.mock.calls).toEqual([[geolocation], [other]]);
    expect(warmCache).toHaveBeenCalledBefore(create);
    expect(create).toHaveBeenCalledExactlyOnceWith({
      requests: [
        {
          custom_id: 'geolocation-1',
          params: { step: 'geolocation', text: 'egy' },
        },
        { custom_id: 'other-1', params: { step: 'other', text: 'egy' } },
        {
          custom_id: 'geolocation-2',
          params: { step: 'geolocation', text: 'kettő' },
        },
      ],
    });
    expect(kafka.producer.sendJson).toHaveBeenCalledWith(
      'ai_pipeline_batches',
      { batchId: 'batch1' },
      'batch1',
    );
    expect(kafka.consumer.commitOffsets).toHaveBeenCalledWith([
      { topic: 'comments', partition: 1, offset: '9' },
    ]);

    await submitter.submit();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('keeps the comments for the next batch when Claude is unavailable', async () => {
    const { kafka, create, submitter } = setup();
    create.mockRejectedValueOnce(new Error('overloaded'));
    await kafka.deliver('5', {
      commentId: '1',
      text: 'egy',
      steps: [geolocation],
    });

    await submitter.submit();
    expect(kafka.consumer.commitOffsets).not.toHaveBeenCalled();

    await submitter.submit();
    expect(create).toHaveBeenCalledTimes(2);
    expect(kafka.consumer.commitOffsets).toHaveBeenCalledTimes(1);
  });

  it('does nothing when batch processing is off', async () => {
    const { kafka, create, submitter } = setup(false);
    await submitter.submit();
    expect(kafka.consumer.start).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});

describe('BatchResultsConsumer', () => {
  const succeeded = (
    commentId: string,
    answer: string,
    step = 'geolocation',
  ) => ({
    custom_id: `${step}-${commentId}`,
    result: { type: 'succeeded', message: { usage: {}, answer } },
  });
  const committed = (offset: string) => [
    [[{ topic: 'ai_pipeline_batches', partition: 1, offset }]],
  ];

  const setup = (results: Record<string, unknown[]>) => {
    const kafka = fakeKafka();
    const batches = {
      retrieve: vi.fn(async (_id: string) => ({ processing_status: 'ended' })),
      results: async (id: string) =>
        (async function* () {
          yield* results[id];
        })(),
    };
    const places = {
      name: 'geolocation',
      isPending: vi.fn(async (_id: string) => true),
      store: vi.fn(),
    };
    const logUsage = vi.fn();
    const service = new BatchResultsConsumer(
      { beta: { messages: { batches } } } as never,
      kafka.client as never,
      {
        step: (name: string) => (name === 'geolocation' ? places : undefined),
      } as never,
      {
        read: (_step: unknown, { answer }: { answer: string }) =>
          JSON.parse(answer),
        logUsage,
      } as never,
    );
    return { kafka, batches, places, logUsage, service };
  };

  it('stores the results of a batch once it has ended, then commits it', async () => {
    const { kafka, batches, places, service } = setup({
      batch1: [
        succeeded('1', '["Wien"]'),
        { custom_id: 'geolocation-2', result: { type: 'expired' } },
        succeeded('3', 'not JSON'),
        succeeded('4', '[]'),
        // A step this version does not have, and a custom_id without a step.
        succeeded('5', '[]', 'removed'),
        { ...succeeded('6', '[]'), custom_id: '6' },
      ],
    });
    batches.retrieve.mockResolvedValueOnce({
      processing_status: 'in_progress',
    });
    await kafka.deliver('0', { batchId: 'batch1' });

    await service.check();
    expect(places.store).not.toHaveBeenCalled();
    expect(kafka.consumer.commitOffsets).not.toHaveBeenCalled();

    await service.check();
    expect(places.store.mock.calls).toEqual([
      ['1', ['Wien']],
      ['4', []],
    ]);
    expect(kafka.consumer.commitOffsets.mock.calls).toEqual(committed('1'));

    await service.check();
    expect(batches.retrieve).toHaveBeenCalledTimes(2);
  });

  it('does not wait for an earlier batch, but commits only after it', async () => {
    const { kafka, batches, places, service } = setup({
      slow: [succeeded('1', '[]')],
      fast: [succeeded('2', '[]')],
    });
    batches.retrieve.mockImplementation(async (id) => ({
      processing_status: id === 'slow' ? 'in_progress' : 'ended',
    }));
    await kafka.deliver('0', { batchId: 'slow' });
    await kafka.deliver('1', { batchId: 'fast' });

    await service.check();
    expect(places.store.mock.calls).toEqual([['2', []]]);
    expect(kafka.consumer.commitOffsets).not.toHaveBeenCalled();

    batches.retrieve.mockResolvedValue({ processing_status: 'ended' });
    await service.check();
    expect(places.store).toHaveBeenCalledTimes(2);
    expect(kafka.consumer.commitOffsets.mock.calls).toEqual(committed('2'));
  });

  it('keeps a batch while the geocoder is down, without storing a result twice', async () => {
    const { kafka, places, service } = setup({
      batch1: [succeeded('1', '[]'), succeeded('2', '["Wien"]')],
    });
    places.store.mockImplementation(async (commentId: string) => {
      if (commentId === '2' && places.store.mock.calls.length === 2) {
        throw new Error('geocoder down');
      }
    });
    await kafka.deliver('0', { batchId: 'batch1' });

    await service.check();
    expect(kafka.consumer.commitOffsets).not.toHaveBeenCalled();

    places.isPending.mockResolvedValueOnce(false);
    await service.check();
    expect(places.store.mock.calls.map(([id]) => id)).toEqual(['1', '2', '2']);
    expect(kafka.consumer.commitOffsets.mock.calls).toEqual(committed('1'));
  });

  it('gives up on a batch that no longer exists', async () => {
    const { kafka, batches, service } = setup({});
    batches.retrieve.mockRejectedValue(
      new Anthropic.NotFoundError(404, undefined, 'gone', new Headers()),
    );
    await kafka.deliver('0', { batchId: 'batch1' });
    await service.check();
    expect(kafka.consumer.commitOffsets.mock.calls).toEqual(committed('1'));
  });
});
