import { DisqusComment } from '@ehog90/spect-entities';
import { Mock } from 'vitest';

import { KafkaProducerService } from '../../../kafka/services/kafka-producer/kafka-producer.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { RecentActiveUsersService } from './recent-active-users.service';

const NOW = new Date('2026-11-08T12:00:00.000Z').getTime();
const MINUTE = 60 * 1000;

const buildComment = (
  forumId: string,
  userId: string | undefined,
  time: Date | string,
) =>
  ({
    forumId,
    commentBody: { author: { userId }, time },
  }) as unknown as DisqusComment;

describe('RecentActiveUsersService', () => {
  let service: RecentActiveUsersService;
  let redis: { addActiveUser: Mock; getActiveUsers: Mock };
  let kafka: { publishRecentActiveUsers: Mock };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    redis = {
      addActiveUser: vi.fn().mockResolvedValue(undefined),
      getActiveUsers: vi.fn().mockResolvedValue([]),
    };
    kafka = {
      publishRecentActiveUsers: vi.fn().mockResolvedValue(undefined),
    };

    service = new RecentActiveUsersService(
      redis as unknown as RedisCacheService,
      kafka as unknown as KafkaProducerService,
    );
  });

  afterEach(async () => {
    await service.onModuleDestroy();
    vi.useRealTimers();
  });

  it('records comments with a userId and a time inside the window', async () => {
    const time = new Date(NOW - 5 * MINUTE);

    await service.recordComment(buildComment('forum-1', 'user-1', time));

    expect(redis.addActiveUser).toHaveBeenCalledWith(
      'forum-1',
      'user-1',
      time.getTime(),
    );
  });

  it('ignores comments without a userId, without a forumId, or outside the window', async () => {
    await service.recordComment(
      buildComment('forum-1', undefined, new Date(NOW)),
    );
    await service.recordComment(buildComment('', 'user-1', new Date(NOW)));
    await service.recordComment(
      buildComment('forum-1', 'user-1', new Date(NOW - 20 * MINUTE)),
    );
    await service.recordComment(
      buildComment('forum-1', 'user-1', 'not-a-date'),
    );

    expect(redis.addActiveUser).not.toHaveBeenCalled();
  });

  it('publishes one whole-dataset message grouped by forum, sorted by most recent activity, after the debounce', async () => {
    redis.getActiveUsers.mockResolvedValue([
      { forumId: 'forum-2', userId: 'user-z', activeAtMs: NOW - 3 * MINUTE },
      { forumId: 'forum-1', userId: 'user-b', activeAtMs: NOW - 10 * MINUTE },
      { forumId: 'forum-1', userId: 'user-a', activeAtMs: NOW - 5 * MINUTE },
      { forumId: 'forum-1', userId: 'user-c', activeAtMs: NOW - 10 * MINUTE },
    ]);

    await service.recordComment(
      buildComment('forum-1', 'user-a', new Date(NOW - 5 * MINUTE)),
    );
    await service.recordComment(
      buildComment('forum-2', 'user-z', new Date(NOW - 3 * MINUTE)),
    );
    expect(kafka.publishRecentActiveUsers).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);

    expect(kafka.publishRecentActiveUsers).toHaveBeenCalledTimes(1);
    expect(kafka.publishRecentActiveUsers).toHaveBeenCalledWith({
      windowMinutes: 15,
      forums: [
        {
          forumId: 'forum-1',
          users: [
            {
              userId: 'user-a',
              lastActiveAt: new Date(NOW - 5 * MINUTE).toISOString(),
            },
            {
              userId: 'user-b',
              lastActiveAt: new Date(NOW - 10 * MINUTE).toISOString(),
            },
            {
              userId: 'user-c',
              lastActiveAt: new Date(NOW - 10 * MINUTE).toISOString(),
            },
          ],
        },
        {
          forumId: 'forum-2',
          users: [
            {
              userId: 'user-z',
              lastActiveAt: new Date(NOW - 3 * MINUTE).toISOString(),
            },
          ],
        },
      ],
      updatedAt: new Date(NOW + 1000).toISOString(),
    });
  });

  it('does not republish when the dataset has not changed', async () => {
    redis.getActiveUsers.mockResolvedValue([
      { forumId: 'forum-1', userId: 'user-a', activeAtMs: NOW - 5 * MINUTE },
    ]);

    await service.recordComment(
      buildComment('forum-1', 'user-a', new Date(NOW - 5 * MINUTE)),
    );
    await vi.advanceTimersByTimeAsync(1000);
    await service.sweep();

    expect(kafka.publishRecentActiveUsers).toHaveBeenCalledTimes(1);
  });

  it('republishes on sweep when users age out of the window, including an empty dataset', async () => {
    redis.getActiveUsers.mockResolvedValueOnce([
      { forumId: 'forum-1', userId: 'user-a', activeAtMs: NOW - 5 * MINUTE },
      { forumId: 'forum-1', userId: 'user-b', activeAtMs: NOW - 10 * MINUTE },
    ]);
    await service.sweep();

    redis.getActiveUsers.mockResolvedValueOnce([
      { forumId: 'forum-1', userId: 'user-a', activeAtMs: NOW - 5 * MINUTE },
    ]);
    await service.sweep();

    redis.getActiveUsers.mockResolvedValueOnce([]);
    await service.sweep();

    expect(kafka.publishRecentActiveUsers).toHaveBeenCalledTimes(3);
    expect(kafka.publishRecentActiveUsers.mock.calls[1][0].forums).toEqual([
      {
        forumId: 'forum-1',
        users: [
          {
            userId: 'user-a',
            lastActiveAt: new Date(NOW - 5 * MINUTE).toISOString(),
          },
        ],
      },
    ]);
    expect(kafka.publishRecentActiveUsers.mock.calls[2][0].forums).toEqual([]);
  });

  it('publishes on the first sweep even when there are no active users', async () => {
    await service.sweep();

    expect(kafka.publishRecentActiveUsers).toHaveBeenCalledWith(
      expect.objectContaining({ windowMinutes: 15, forums: [] }),
    );
  });

  it('retries a failed publish on the next sweep', async () => {
    redis.getActiveUsers.mockResolvedValue([
      { forumId: 'forum-1', userId: 'user-a', activeAtMs: NOW - 5 * MINUTE },
    ]);
    kafka.publishRecentActiveUsers.mockRejectedValueOnce(
      new Error('broker down'),
    );

    await service.sweep();
    await service.sweep();

    expect(kafka.publishRecentActiveUsers).toHaveBeenCalledTimes(2);
  });
});
