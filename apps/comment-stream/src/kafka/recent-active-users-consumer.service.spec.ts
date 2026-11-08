import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type { RecentActiveUsersMessage } from '../types/live-events.types.js';
import { RecentActiveUsersConsumerService } from './recent-active-users-consumer.service.js';

const kafkaMock = vi.hoisted(() => ({
  run: vi.fn(),
  fetchTopicOffsets: vi.fn(),
}));

vi.mock('kafkajs', () => ({
  logLevel: { NOTHING: 0 },
  Kafka: class {
    consumer() {
      return {
        connect: vi.fn(async () => {}),
        disconnect: vi.fn(async () => {}),
        subscribe: vi.fn(async () => {}),
        run: kafkaMock.run,
      };
    }
    admin() {
      return {
        connect: vi.fn(async () => {}),
        disconnect: vi.fn(async () => {}),
        fetchTopicOffsets: kafkaMock.fetchTopicOffsets,
      };
    }
  },
}));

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
  let emitRecentActiveUsers: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    emitRecentActiveUsers = vi.fn();
    kafkaMock.run.mockResolvedValue(undefined);
  });

  it('relays the latest state to the gateway once caught up', async () => {
    kafkaMock.fetchTopicOffsets.mockResolvedValue([
      { partition: 0, low: '0', high: '1', offset: '1' },
    ]);
    const service = new RecentActiveUsersConsumerService({
      emitRecentActiveUsers,
    } as unknown as LiveEventsGateway);

    service.onModuleInit();
    await vi.waitFor(() => expect(kafkaMock.run).toHaveBeenCalled());
    const eachMessage = kafkaMock.run.mock.calls[0][0].eachMessage;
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
