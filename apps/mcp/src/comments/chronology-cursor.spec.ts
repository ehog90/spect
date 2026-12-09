import type { Comment } from '@ehog90/spect-entities';

import { recentActivityEntries } from './activity.tools';
import { ChronologyCursor } from './chronology-cursor';

describe('ChronologyCursor', () => {
  it('encodes .NET ticks, like the former server', () => {
    // From the .NET server: 2026-12-09T15:43:02.559Z, comment 5006.
    const cursor = new ChronologyCursor(
      new Date('2026-12-09T15:43:02.559Z'),
      '5006',
    );
    expect(cursor.encode()).toBe('NjM5MzI0Mjc3ODI1NTkwMDAwfDUwMDY');
  });

  it('parses its own encoding', () => {
    const parsed = ChronologyCursor.tryParse('NjM5MzI0Mjc3ODI1NTkwMDAwfDUwMDY');
    expect(parsed?.time.toISOString()).toBe('2026-12-09T15:43:02.559Z');
    expect(parsed?.disqusId).toBe('5006');
  });

  it.each([
    'nem-cursor!!',
    'MTIzfA',
    Buffer.from('x|1').toString('base64'),
    Buffer.from('-1|1').toString('base64'),
  ])('rejects %s', (value) => {
    expect(ChronologyCursor.tryParse(value)).toBeNull();
  });
});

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
