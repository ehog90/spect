import {
  buildSlidingWordCloud,
  countPerDay,
  countWords,
  diffCounts,
  topWords,
} from './word-cloud';

const DAY = 86_400_000;

describe('word cloud', () => {
  it('buckets by day, and the diff gives a sliding step', () => {
    const end = new Date(Date.UTC(2026, 10, 28));
    const at = (ms: number) => new Date(end.getTime() + ms);
    const perDay = countPerDay(
      [
        { time: at(-3_600_000), raw: 'kutya kutya' }, // day 0
        { time: at(-DAY), raw: 'ebéd' }, // day 0 (start is inclusive)
        { time: at(-DAY - 1), raw: 'macska' }, // day 1 (last millisecond)
        { time: at(-2 * DAY - 1), raw: 'kutya' }, // day 2 (last millisecond)
        { time: at(-2 * DAY - 3_600_000), raw: 'madár' }, // day 2
        { time: at(-9 * DAY), raw: 'kívül' }, // outside
        { time: end, raw: 'jövő' }, // exclusive end
      ],
      end,
      3,
      false,
    );

    expect(perDay[0].get('kutya')).toBe(2);
    expect(perDay[0].get('ebéd')).toBe(1);
    expect(perDay[1].get('macska')).toBe(1);
    expect(perDay[2].get('kutya')).toBe(1);
    expect(perDay[2].get('madár')).toBe(1);
    const all = perDay.flatMap((day) => [...day.keys()]);
    expect(all).not.toContain('kívül');
    expect(all).not.toContain('jövő');

    // Window of 2 days at offset 0 = days 0,1; sliding back one day drops day 0 and adds day 2.
    const delta = diffCounts(perDay[2], perDay[0]);
    expect(delta.get('kutya')).toBe(-1);
    expect(delta.get('madár')).toBe(1);
    expect(delta.get('ebéd')).toBe(-1);
    expect(delta.size).toBe(3);

    const cloud = buildSlidingWordCloud(perDay, end, 2, 1);
    expect(cloud.words.get('kutya')).toBe(2);
    expect(cloud.steps).toEqual([{ offsetDays: 1, delta }]);
  });

  it('counts words case-insensitively and skips URLs, entities and short words', () => {
    const counts = countWords(
      ['Jó a Kert, a kert jó &quot;kert&quot; https://example.com/kert kert'],
      false,
    );
    expect(counts.get('kert')).toBe(4);
    expect(counts.has('jó')).toBe(false);
    expect(counts.has('a')).toBe(false);
    expect(counts.has('quot')).toBe(false);
    expect(counts.has('https')).toBe(false);
  });

  it('merges common Hungarian endings and keeps accents', () => {
    const counts = countWords(
      ['házak házakban', 'macskának macska kertek kert'],
      true,
    );
    expect(counts.get('ház')).toBe(2);
    expect(counts.get('macska')).toBe(2);
    expect(counts.get('kert')).toBe(2);
  });

  it('counts a large batch', () => {
    const counts = countWords(
      Array.from({ length: 1000 }, (_, i) =>
        i % 2 === 0 ? 'kert alma' : 'kert',
      ),
      false,
    );
    expect(counts.get('kert')).toBe(1000);
    expect(counts.get('alma')).toBe(500);
  });

  it('leaves out common words', () => {
    const counts = countWords(['hogy minden kert ami kert'], false);
    expect(counts.get('kert')).toBe(2);
    expect(counts.has('hogy')).toBe(false);
    expect(counts.has('minden')).toBe(false);
    expect(counts.has('ami')).toBe(false);
  });

  it('counts stemming exceptions as written', () => {
    const counts = countWords(['vonat gyerek telefon'], true);
    expect(counts.get('vonat')).toBe(1);
    expect(counts.get('gyerek')).toBe(1);
    expect(counts.get('telefon')).toBe(1);
  });

  it('maps stem overrides to their fixed stem', () => {
    const counts = countWords(['autink'], true);
    expect(counts.get('auti')).toBe(1);
    expect(counts.has('aut')).toBe(false);
  });

  it('leaves short stems and words without endings alone', () => {
    const counts = countWords(['katonák katona macskák macska kas'], true);
    expect(counts.get('katona')).toBe(2);
    expect(counts.get('macska')).toBe(2);
    expect(counts.get('kas')).toBe(1);
  });

  it('sorts by frequency, ties in ordinal order', () => {
    const counts = new Map([
      ['b', 2],
      ['á', 2],
      ['a', 2],
      ['c', 5],
    ]);
    expect(topWords(counts, 3)).toEqual([
      { word: 'c', count: 5 },
      { word: 'a', count: 2 },
      { word: 'b', count: 2 },
    ]);
  });
});
