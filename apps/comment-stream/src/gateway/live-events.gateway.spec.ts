import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveThreadsMessage } from '../types/live-events.types.js';
import { LiveEventsGateway } from './live-events.gateway.js';

const snapshot: LiveThreadsMessage = {
  threads: [{ threadId: 't1', forumId: 'forum' }],
  added: ['t1'],
  removed: [],
  updatedAt: '2026-11-01T10:00:00Z',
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
