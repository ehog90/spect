import { Subject } from 'rxjs';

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
});
