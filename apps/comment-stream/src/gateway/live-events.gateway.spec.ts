import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  BackfillProgressMessage,
  LiveThreadsMessage,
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
