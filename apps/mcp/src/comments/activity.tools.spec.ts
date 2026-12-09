import type { Comment } from '@ehog90/spect-entities';

import { recentActivityEntries } from './activity.tools';

describe('recentActivityEntries', () => {
  const comment = (forum: string, userId: string, time: string) =>
    ({
      forum,
      comment: { disqusId: time, time: new Date(time), author: { userId } },
    }) as unknown as Comment;

  it('groups by forum, then by user, most recently active first', () => {
    const entries = recentActivityEntries([
      comment('f1', 'u1', '2026-12-09T10:05:00Z'),
      comment('f2', 'u2', '2026-12-09T10:04:00Z'),
      comment('f1', 'u2', '2026-12-09T10:03:00Z'),
      comment('f1', 'u1', '2026-12-09T10:02:00Z'),
    ]);
    expect(entries.map((entry) => entry.forumId)).toEqual(['f1', 'f2']);
    expect(entries[0].activity).toEqual([
      { userId: 'u1', lastTime: new Date('2026-12-09T10:05:00Z'), count: 2 },
      { userId: 'u2', lastTime: new Date('2026-12-09T10:03:00Z'), count: 1 },
    ]);
  });
});
