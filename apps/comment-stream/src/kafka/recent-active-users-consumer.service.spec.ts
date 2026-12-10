import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeKafkaClient, lastOffsets } from '../../test/fake-kafka-client.js';
import type { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { RecentActiveUsersMessage } from '../types/live-events.types.js';
import { RecentActiveUsersConsumerService } from './recent-active-users-consumer.service.js';

const state: RecentActiveUsersMessage = {
  windowMinutes: 15,
  forums: [
    {
      forumId: 'forum',
      users: [{ userId: 'u1', lastActiveAt: '2026-11-01T10:00:00Z' }],
    },
  ],
  updatedAt: '2026-11-01T10:00:00Z',
};

describe('RecentActiveUsersConsumerService', () => {
  let kafka: ReturnType<typeof createFakeKafkaClient>;
  let emitRecentActiveUsers: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    emitRecentActiveUsers = vi.fn();
    kafka = createFakeKafkaClient();
  });

  it('relays the latest state to the gateway once caught up', async () => {
    kafka.fetchLastOffsets.mockResolvedValue(
      lastOffsets([{ partition: 0, low: '0', high: '1' }]),
    );
    const service = new RecentActiveUsersConsumerService({
      emitRecentActiveUsers,
    } as unknown as LiveEventsGateway, kafka.client);

    service.onModuleInit();
    await vi.waitFor(() => expect(kafka.consumers[0]?.started).toBe(true));
    const eachMessage = kafka.consumers[0].options.eachMessage as unknown as (payload: {
      partition: number;
      message: { offset: string; value: Buffer };
    }) => Promise<void>;
    await eachMessage({
      partition: 0,
      message: {
        offset: '0',
        value: Buffer.from(JSON.stringify(state)),
      },
    });

    expect(emitRecentActiveUsers).toHaveBeenCalledWith(state);
  });
});
