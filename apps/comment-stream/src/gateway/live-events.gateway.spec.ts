import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  BackfillProgressMessage,
  Comment,
  LiveThreadsMessage,
  RecentActiveUsersMessage,
  TickEvent,
  Vote,
} from '../types/live-events.types.js';
import { LiveEventsGateway } from './live-events.gateway.js';

const snapshot: LiveThreadsMessage = {
  threads: [{ threadId: 't1', forumId: 'forum' }],
  added: ['t1'],
  removed: [],
  updatedAt: '2026-11-01T10:00:00Z',
};

const backfill: BackfillProgressMessage = {
  backfillId: 'b1',
  status: 'in_progress',
  hours: 24,
  startedAt: '2026-11-01T09:00:00Z',
  earliestTime: '2026-10-31T09:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z',
  finishedAt: null,
  forumsTotal: 2,
  forumsCompleted: 1,
  totalComments: 5,
  forums: [{ forumId: 'forum', count: 5, completed: true }],
  error: null,
};

describe('LiveEventsGateway live threads', () => {
  let gateway: LiveEventsGateway;
  let roomEmit: ReturnType<typeof vi.fn>;
  let server: { to: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    gateway = new LiveEventsGateway();
    roomEmit = vi.fn();
    server = { to: vi.fn(() => ({ emit: roomEmit })) };
    (gateway as unknown as { server: typeof server }).server = server;
  });

  function fakeClient() {
    return { id: 'c1', join: vi.fn(async () => {}), emit: vi.fn() };
  }

  it('joins the live_threads room and sends nothing when no snapshot is known yet', () => {
    const client = fakeClient();
    gateway.handleConnection(client as never);

    expect(client.join).toHaveBeenCalledWith('live_threads');
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('sends the current snapshot to a client on connect', () => {
    gateway.emitLiveThreads(snapshot);

    const client = fakeClient();
    gateway.handleConnection(client as never);

    expect(client.emit).toHaveBeenCalledWith('live_threads', snapshot);
  });

  it('broadcasts updates to the live_threads room', () => {
    gateway.emitLiveThreads(snapshot);

    expect(server.to).toHaveBeenCalledWith('live_threads');
    expect(roomEmit).toHaveBeenCalledWith('live_threads', snapshot);
  });
});

describe('LiveEventsGateway backfill progress', () => {
  let gateway: LiveEventsGateway;
  let roomEmit: ReturnType<typeof vi.fn>;
  let server: { to: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    gateway = new LiveEventsGateway();
    roomEmit = vi.fn();
    server = { to: vi.fn(() => ({ emit: roomEmit })) };
    (gateway as unknown as { server: typeof server }).server = server;
  });

  function fakeClient() {
    return { id: 'c1', join: vi.fn(async () => {}), emit: vi.fn() };
  }

  it('joins the backfill_progress room and sends nothing when no snapshot is known yet', () => {
    const client = fakeClient();
    gateway.handleConnection(client as never);

    expect(client.join).toHaveBeenCalledWith('backfill_progress');
    expect(client.emit).not.toHaveBeenCalledWith(
      'backfill_progress',
      expect.anything(),
    );
  });

  it('sends the latest backfill snapshot to a client on connect', () => {
    gateway.emitBackfillProgress(backfill);

    const client = fakeClient();
    gateway.handleConnection(client as never);

    expect(client.emit).toHaveBeenCalledWith('backfill_progress', backfill);
  });

  it('broadcasts updates to the backfill_progress room', () => {
    gateway.emitBackfillProgress(backfill);

    expect(server.to).toHaveBeenCalledWith('backfill_progress');
    expect(roomEmit).toHaveBeenCalledWith('backfill_progress', backfill);
  });
});

const recentActiveUsers: RecentActiveUsersMessage = {
  windowMinutes: 15,
  forums: [
    {
      forumId: 'forum',
      users: [{ userId: 'u1', lastActiveAt: '2026-11-01T10:00:00Z' }],
    },
  ],
  updatedAt: '2026-11-01T10:00:00Z',
};

describe('LiveEventsGateway recent active users', () => {
  let gateway: LiveEventsGateway;
  let roomEmit: ReturnType<typeof vi.fn>;
  let server: { to: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    gateway = new LiveEventsGateway();
    roomEmit = vi.fn();
    server = { to: vi.fn(() => ({ emit: roomEmit })) };
    (gateway as unknown as { server: typeof server }).server = server;
  });

  function fakeClient() {
    return { id: 'c1', join: vi.fn(async () => {}), emit: vi.fn() };
  }

  it('sends nothing on join when no state is known yet', () => {
    const client = fakeClient();
    gateway.joinRoom(client as never, 'recent_active_users');

    expect(client.join).toHaveBeenCalledWith('recent_active_users');
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('sends the last state to a client that joins the room', () => {
    gateway.emitRecentActiveUsers(recentActiveUsers);

    const client = fakeClient();
    gateway.joinRoom(client as never, 'recent_active_users');

    expect(client.emit).toHaveBeenCalledTimes(1);
    expect(client.emit).toHaveBeenCalledWith(
      'recent_active_users',
      recentActiveUsers,
    );
  });

  it('does not send the state when joining other rooms', () => {
    gateway.emitRecentActiveUsers(recentActiveUsers);

    const client = fakeClient();
    gateway.joinRoom(client as never, 'live_threads');

    expect(client.emit).not.toHaveBeenCalled();
  });

  it('broadcasts updates to the recent_active_users room', () => {
    gateway.emitRecentActiveUsers(recentActiveUsers);

    expect(server.to).toHaveBeenCalledWith('recent_active_users');
    expect(roomEmit).toHaveBeenCalledWith(
      'recent_active_users',
      recentActiveUsers,
    );
  });
});

const thread = 't1';

const comment: Comment = {
  forumId: 'forum',
  threadBody: {
    threadId: thread,
    name: 'Thread',
    link: 'https://example.com/t1',
    created: new Date('2026-11-01T10:00:00Z'),
    slug: 'thread',
  },
  unsavedMedia: [],
  images: null,
  commentBody: {
    disqusId: 'c1',
    author: { userName: 'user', displayName: 'User', userId: 'u1' },
    message: { raw: 'hi', formatted: 'hi', hash: 'h' },
    time: new Date('2026-11-01T10:00:00Z'),
  },
  votesData: { upvotes: [], downvotes: [] },
};

const vote: Vote = {
  forumId: 'forum',
  commentId: 'c1',
  voteId: 'v1',
  threadId: thread,
  vote: 1,
  votePrev: 0,
  recipientUserId: 'u1',
  voterUserId: 'u2',
};

describe('LiveEventsGateway thread rooms', () => {
  let gateway: LiveEventsGateway;
  let roomEmit: ReturnType<typeof vi.fn>;
  let server: { to: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    gateway = new LiveEventsGateway();
    roomEmit = vi.fn();
    server = { to: vi.fn(() => ({ emit: roomEmit })) };
    (gateway as unknown as { server: typeof server }).server = server;
  });

  function fakeClient() {
    return {
      id: 'c1',
      join: vi.fn(async () => {}),
      leave: vi.fn(async () => {}),
      emit: vi.fn(),
    };
  }

  it('joins and leaves the thread:<threadId> room', () => {
    const client = fakeClient();

    gateway.joinThread(client as never, thread);
    expect(client.join).toHaveBeenCalledWith(`thread:${thread}`);

    gateway.leaveThread(client as never, thread);
    expect(client.leave).toHaveBeenCalledWith(`thread:${thread}`);
  });

  it('ignores join and leave requests without a thread ID', () => {
    const client = fakeClient();

    gateway.joinThread(client as never, '');
    gateway.leaveThread(client as never, '');
    gateway.joinThread(client as never, undefined as never);
    gateway.leaveThread(client as never, 42 as never);

    expect(client.join).not.toHaveBeenCalled();
    expect(client.leave).not.toHaveBeenCalled();
  });

  it('sends comments to the comments room and the thread room in one broadcast', () => {
    gateway.emitComment(comment);

    expect(server.to).toHaveBeenCalledTimes(1);
    expect(server.to).toHaveBeenCalledWith(['comments', `thread:${thread}`]);
    expect(roomEmit).toHaveBeenCalledWith('comments', comment);
  });

  it('sends regorings to the regorings room and the thread room', () => {
    gateway.emitRegoring(comment);

    expect(server.to).toHaveBeenCalledWith(['regorings', `thread:${thread}`]);
    expect(roomEmit).toHaveBeenCalledWith('regorings', comment);
  });

  it('sends votes to the votes room and the thread room', () => {
    gateway.emitVote(vote);

    expect(server.to).toHaveBeenCalledWith(['votes', `thread:${thread}`]);
    expect(roomEmit).toHaveBeenCalledWith('votes', vote);
  });

  it('sends ticks with a threadId to the thread room', () => {
    const tick: TickEvent = { eventType: 'TYPING', threadId: thread };

    gateway.emitTick(tick);

    expect(server.to).toHaveBeenCalledWith(['ticks', `thread:${thread}`]);
    expect(roomEmit).toHaveBeenCalledWith('ticks', tick);
  });

  it('sends ticks without a threadId only to the ticks room', () => {
    const tick: TickEvent = { eventType: 'MEDIA', threadId: null };

    gateway.emitTick(tick);

    expect(server.to).toHaveBeenCalledWith(['ticks']);
    expect(roomEmit).toHaveBeenCalledWith('ticks', tick);
  });

  it('never sends saved media to a thread room', () => {
    gateway.emitSavedMedia({
      resolvedUrl: 'https://example.com/a.png',
      isAnimated: false,
      name: 'a.png',
      lastTime: '2026-11-01T10:00:00Z',
      authorId: 'u1',
      size: 1,
      commentsCount: 1,
      lastForum: 'forum',
      lastUserId: 'u1',
      lastUserName: 'user',
    });

    expect(server.to).toHaveBeenCalledWith('saved_media');
  });
});
