import {
  encodeChronologyCursor,
  parseChronologyCursor,
} from './chronology-cursor';
import {
  cleanCommentText,
  htmlDecode,
  MAX_CLEAN_LENGTH,
} from './comment-text-cleaner';
import { utcDateTime, utcDateTimeOffset } from './dotnet-json';
import {
  buildChronologyPage,
  threadStatPoints,
  toCompactComment,
  toThreadDto,
} from './thread-dtos';
import { buildThreadText } from './thread-text';

describe('chronology cursor', () => {
  it('is compatible with the cursors of the .NET server', () => {
    // A NextCursor of the .NET server: 2026-12-09T16:03:02.559Z, comment 5004.
    const cursor = parseChronologyCursor('NjM5MzI0Mjg5ODI1NTkwMDAwfDUwMDQ');
    expect(cursor).toEqual({
      time: new Date('2026-12-09T16:03:02.559Z'),
      disqusId: '5004',
    });
    expect(encodeChronologyCursor(cursor!)).toBe(
      'NjM5MzI0Mjg5ODI1NTkwMDAwfDUwMDQ',
    );
  });

  it('rejects values that are not cursors', () => {
    expect(parseChronologyCursor('not-a-cursor')).toBeNull();
    expect(parseChronologyCursor('MTIzfA')).toBeNull(); // "123|" without an ID
    expect(parseChronologyCursor('###')).toBeNull();
  });
});

describe('cleanCommentText', () => {
  it('drops quoted lines, HTML, links and extra whitespace', () => {
    expect(
      cleanCommentText(
        '> idézet\nVálasz <b>Budapestről</b>  https://example.hu/x &amp; www.x.hu\n\n',
      ),
    ).toBe('Válasz Budapestről &');
  });

  it('returns null when fewer than three letters are left', () => {
    expect(cleanCommentText('https://example.hu/kep.jpg')).toBeNull();
    expect(cleanCommentText('ok 1234')).toBeNull();
    expect(cleanCommentText(null)).toBeNull();
    expect(cleanCommentText('   ')).toBeNull();
  });

  it('cuts long texts at a word', () => {
    const text = cleanCommentText(`${'szó '.repeat(500)}vége`)!;
    expect(text.endsWith('…')).toBe(true);
    expect(text.length).toBeLessThanOrEqual(MAX_CLEAN_LENGTH + 1);
    expect(text.at(-2)).not.toBe(' ');
  });

  it('decodes named and numeric entities', () => {
    expect(htmlDecode('&quot;a&quot; &#233; &#xE1; &nbsp;&unknown;')).toBe(
      '"a" é á  &unknown;',
    );
  });
});

describe('.NET JSON dates', () => {
  it('trims the fraction of the second', () => {
    expect(utcDateTime(new Date('2026-12-09T15:00:00.000Z'))).toBe(
      '2026-12-09T15:00:00Z',
    );
    expect(utcDateTime(new Date('2026-12-09T15:00:00.120Z'))).toBe(
      '2026-12-09T15:00:00.12Z',
    );
    expect(utcDateTime(null)).toBe('0001-01-01T00:00:00');
    expect(utcDateTimeOffset(new Date('2026-12-09T15:00:00.831Z'))).toBe(
      '2026-12-09T15:00:00.831+00:00',
    );
  });
});

describe('thread DTOs', () => {
  const thread = {
    tId: 't1',
    cT: ' ',
    ti: 'Title',
    l: 'https://example.hu/t1',
    t: new Date('2026-12-09T10:00:00Z'),
    s: 'slug',
    f: 'forum',
    lp: new Date('2026-12-09T12:00:00Z'),
    st: {
      '2026-12-09T10:00Z': { c: 1, v: 0 },
      '2026-12-09T09:50Z': { c: 2 },
      '2026-12-09T11:10Z': { c: 1, v: 3 },
    },
  };

  it('falls back to the title when the clean title is blank', () => {
    expect(toThreadDto(thread)).toEqual({
      threadId: 't1',
      title: 'Title',
      link: 'https://example.hu/t1',
      forumId: 'forum',
      slug: 'slug',
      created: '2026-12-09T10:00:00Z',
      lastPush: '2026-12-09T12:00:00Z',
      commentCount: 0,
    });
  });

  it('lists the stat windows from a time, oldest first', () => {
    expect(threadStatPoints(thread, new Date('2026-12-09T10:00:00Z'))).toEqual([
      { bucket: '2026-12-09T10:00:00Z', comments: 1, votes: 0 },
      { bucket: '2026-12-09T11:10:00Z', comments: 1, votes: 3 },
    ]);
  });

  it('leaves the author, thread and images out of a comment read for places', () => {
    const record = {
      comment: {
        disqusId: '1',
        time: new Date('2026-12-09T10:00:00Z'),
        message: { raw: 'Szegeden <i>esik</i>' },
      },
      thread: { threadId: 't1' },
      images: [{}],
    };
    expect(toCompactComment(record, true, true)).toEqual({
      id: '1',
      time: '2026-12-09T10:00:00Z',
      text: 'Szegeden esik',
    });
    expect(toCompactComment(record, false)).toEqual({
      id: '1',
      time: '2026-12-09T10:00:00Z',
      text: 'Szegeden <i>esik</i>',
      images: 1,
    });
  });

  it('nests the replies newest first, ties by Disqus ID descending', () => {
    const c = (id: string, minute: number, p: string | null = null) => ({
      p,
      comment: {
        disqusId: id,
        time: new Date(Date.UTC(2026, 11, 9, 10, minute)),
      },
    });
    const page = buildChronologyPage([
      {
        ...c('1', 0),
        replies: [c('2', 1, '1'), c('3', 1, '1'), c('4', 5, '2')],
      },
    ]);
    expect(page[0].children.map((n) => n.comment.comment?.disqusId)).toEqual([
      '3',
      '2',
    ]);
    expect(
      page[0].children[1].children.map((n) => n.comment.comment?.disqusId),
    ).toEqual(['4']);
  });
});

describe('buildThreadText', () => {
  it('writes a header and one indented line per comment', () => {
    const text = buildThreadText(
      { tId: 't1', cT: 'Cím', f: 'forum', l: 'https://example.hu' },
      't1',
      [
        {
          comment: {
            disqusId: '2',
            time: new Date('2026-12-09T10:05:00Z'),
            author: { username: 'u' },
            message: { raw: 'b\r\nc' },
          },
          p: '1',
        },
        {
          comment: {
            disqusId: '1',
            time: new Date('2026-12-09T10:00:00Z'),
            author: { displayName: 'A' },
            message: { raw: 'a' },
          },
        },
      ],
      new Date('2026-12-09T12:00:00Z'),
    );
    expect(text.split('\n').slice(1)).toEqual([
      'Thread: Cím',
      'Forum: forum',
      'URL: https://example.hu',
      'Exported: 2026-12-09 12:00:00 UTC',
      '-'.repeat(80),
      '[2026-12-09 10:00] A: a',
      '  [2026-12-09 10:05] u: b c',
      '',
    ]);
  });
});
