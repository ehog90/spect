import { KafkaProducerService } from '../../../kafka/services/kafka-producer/kafka-producer.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { LiveThreadsDistributorService } from './live-threads-distributor.service';

describe('LiveThreadsDistributorService', () => {
  let setLiveThreads: jest.Mock;
  let publishLiveThreads: jest.Mock;
  let service: LiveThreadsDistributorService;

  const thread = (threadId: string) => ({ threadId, forumId: 'forum' });

  beforeEach(() => {
    setLiveThreads = jest.fn().mockResolvedValue(undefined);
    publishLiveThreads = jest.fn().mockResolvedValue(undefined);
    service = new LiveThreadsDistributorService(
      { setLiveThreads } as unknown as RedisCacheService,
      { publishLiveThreads } as unknown as KafkaProducerService,
    );
  });

  it('writes the sorted threads to redis and publishes the first snapshot', async () => {
    await service.distribute([thread('b'), thread('a')]);

    expect(setLiveThreads).toHaveBeenCalledWith([thread('a'), thread('b')]);
    expect(publishLiveThreads).toHaveBeenCalledWith(
      expect.objectContaining({
        threads: [thread('a'), thread('b')],
        added: ['a', 'b'],
        removed: [],
        updatedAt: expect.any(String),
      }),
    );
  });

  it('publishes an initial empty snapshot', async () => {
    await service.distribute([]);

    expect(publishLiveThreads).toHaveBeenCalledWith(
      expect.objectContaining({ threads: [], added: [], removed: [] }),
    );
  });

  it('publishes the diff when the set changes', async () => {
    await service.distribute([thread('a'), thread('b')]);
    await service.distribute([thread('b'), thread('c')]);

    expect(publishLiveThreads).toHaveBeenLastCalledWith(
      expect.objectContaining({
        threads: [thread('b'), thread('c')],
        added: ['c'],
        removed: ['a'],
      }),
    );
  });

  it('refreshes redis but does not notify when nothing changed', async () => {
    await service.distribute([thread('a')]);
    await service.distribute([thread('a')]);

    expect(setLiveThreads).toHaveBeenCalledTimes(2);
    expect(publishLiveThreads).toHaveBeenCalledTimes(1);
  });

  it('retries the notification after a failed publish', async () => {
    publishLiveThreads.mockRejectedValueOnce(new Error('kafka down'));

    await service.distribute([thread('a')]);
    await service.distribute([thread('a')]);

    expect(publishLiveThreads).toHaveBeenCalledTimes(2);
    expect(publishLiveThreads).toHaveBeenLastCalledWith(
      expect.objectContaining({ added: ['a'], removed: [] }),
    );
  });

  it('applies concurrent distributions in call order', async () => {
    let releaseFirst: () => void;
    setLiveThreads.mockImplementationOnce(
      () => new Promise<void>((resolve) => (releaseFirst = resolve)),
    );

    const first = service.distribute([thread('a')]);
    const second = service.distribute([thread('b')]);
    await new Promise((resolve) => setImmediate(resolve));
    expect(setLiveThreads).toHaveBeenCalledTimes(1);

    releaseFirst();
    await Promise.all([first, second]);

    expect(setLiveThreads.mock.calls).toEqual([
      [[thread('a')]],
      [[thread('b')]],
    ]);
    expect(publishLiveThreads).toHaveBeenLastCalledWith(
      expect.objectContaining({ added: ['b'], removed: ['a'] }),
    );
  });
});
