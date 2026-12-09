import type { Comment } from '@ehog90/spect-entities';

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

