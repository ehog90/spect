import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { LiveStream } from '../live-stream';
import { LiveStreamStore } from './live-stream.store';

describe('LiveStreamStore', () => {
  it('removes streams that have been idle for more than 24 hours', () => {
    const store = new LiveStreamStore();
    const stream = new LiveStream(new Subject(), 'thread-id', 'forum-id');
    stream.working = true;
    stream.lastMessage = new Date(Date.now() - 24 * 60 * 60 * 1000 - 1);
    store.addStream(stream);

    expect(store.removeNonWorkingThreads()).toEqual(['thread-id']);
    expect(stream.working).toBe(false);
    expect(store.streamInfo).toHaveLength(0);
  });

  it('signals changes only when the set of streams changes', () => {
    const store = new LiveStreamStore();
    const onChange = vi.fn();
    store.changes.subscribe(onChange);
    const stream = new LiveStream(new Subject(), 'thread-id', 'forum-id');

    store.addStream(stream);
    store.addStream(new LiveStream(new Subject(), 'thread-id', 'forum-id'));
    store.removeStream('missing');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(store.liveThreads).toEqual([
      { threadId: 'thread-id', forumId: 'forum-id' },
    ]);

    store.removeStream('thread-id');
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(store.liveThreads).toEqual([]);
  });
});
