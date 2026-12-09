import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIN_WORD_LENGTH = 3;
const MIN_STEM_LENGTH = 3;
const MAX_SUFFIXES_STRIPPED = 2;
const MS_PER_DAY = 86_400_000;

// URLs and HTML entities (e.g. &quot;) are removed so they do not become words.
const NOISE_REGEX = /https?:\/\/\S+|&#?\w+;/giu;
const WORD_REGEX = /\p{L}+/gu;

// Inflectional endings (case, plural, possessive, person), sorted longest-first so the longest match wins. Single
// letters (-k, -t, -n, -m, -d) are left out because they would cut too many ordinary words.
const HUNGARIAN_SUFFIXES = [
  ...new Set([
    'ival',
    'ivel',
    'atok',
    'etek',
    'ötök',
    'ink',
    'unk',
    'ünk',
    'juk',
    'jük',
    'nak',
    'nek',
    'ban',
    'ben',
    'ból',
    'ből',
    'ról',
    'ről',
    'tól',
    'től',
    'hoz',
    'hez',
    'höz',
    'nál',
    'nél',
    'val',
    'vel',
    'ért',
    'kor',
    'ig',
    'ra',
    're',
    'ba',
    'be',
    'on',
    'en',
    'ön',
    'ot',
    'et',
    'öt',
    'at',
    'ok',
    'ek',
    'ök',
    'ak',
    'ik',
    'ól',
    'ől',
    'im',
    'id',
    'ja',
    'je',
    'ai',
    'ei',
    'ái',
    'éi',
  ]),
]
  // A stable sort, like LINQ's OrderByDescending: equal lengths keep their order.
  .sort((a, b) => b.length - a.length);

/** The trimmed non-empty lines of a word list, without # comments. */
const readEntryLines = (name: string): string[] =>
  readFileSync(join(__dirname, '..', 'assets', 'word-lists', name), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

const loadWordList = (name: string): Set<string> =>
  new Set(
    readEntryLines(name)
      .filter((line) => !line.includes('='))
      .map((line) => line.toLowerCase()),
  );

// Lines in the form "word=stem" map a word to a fixed stem, bypassing suffix stripping.
const loadStemOverrides = (name: string): Map<string, string> => {
  const overrides = new Map<string, string>();
  for (const line of readEntryLines(name)) {
    const separator = line.indexOf('=');
    if (separator >= 0) {
      overrides.set(
        line.slice(0, separator).trim().toLowerCase(),
        line
          .slice(separator + 1)
          .trim()
          .toLowerCase(),
      );
    }
  }
  return overrides;
};

let lists:
  | {
      exceptions: Set<string>;
      overrides: Map<string, string>;
      common: Set<string>;
    }
  | undefined;

const wordLists = () =>
  (lists ??= {
    // Exceptions are kept as written instead of being stemmed.
    exceptions: loadWordList('hungarian-stem-exceptions.txt'),
    overrides: loadStemOverrides('hungarian-stem-exceptions.txt'),
    // Common words are never counted. They are matched on the lowercase surface form, before stemming.
    common: loadWordList('hungarian-common-words.txt'),
  });

export type WordCounts = Map<string, number>;

/** Reads both word lists up front (at startup), so the first word cloud does not pay for it. */
export const preloadWordLists = (): void => {
  wordLists();
};

/** Word frequencies of the messages. */
export const countWords = (
  messages: Iterable<string | null | undefined>,
  hungarianStem: boolean,
): WordCounts => {
  const counts: WordCounts = new Map();
  for (const message of messages) {
    countInto(message, hungarianStem, counts);
  }
  return counts;
};

/** Adds the words of one message to the counts. */
export const countInto = (
  message: string | null | undefined,
  hungarianStem: boolean,
  counts: WordCounts,
): void => {
  if (!message) {
    return;
  }
  const { common } = wordLists();
  for (const match of message.replace(NOISE_REGEX, ' ').matchAll(WORD_REGEX)) {
    let word = match[0].toLowerCase();
    if (word.length < MIN_WORD_LENGTH || common.has(word)) {
      continue;
    }
    if (hungarianStem) {
      word = stripHungarianSuffixes(word);
    }
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
};

/**
 * Counts words per day in a single pass. Index 0 is the day ending at `endUtc` (exclusive), index 1 the day before
 * it, and so on. Comments outside the `dayCount` days are ignored.
 */
export const countPerDay = (
  comments: Iterable<{ time: Date; raw: string | null | undefined }>,
  endUtc: Date,
  dayCount: number,
  hungarianStem: boolean,
): WordCounts[] => {
  const days: WordCounts[] = Array.from({ length: dayCount }, () => new Map());
  const end = endUtc.getTime();
  for (const comment of comments) {
    const time = new Date(comment.time).getTime();
    if (time >= end) {
      continue;
    }
    // ((end - time) in ticks - 1) / ticks per day: the start of a day is inclusive, its end exclusive.
    const index = Math.floor(
      ((end - time) * 10_000 - 1) / (MS_PER_DAY * 10_000),
    );
    if (index < dayCount) {
      countInto(comment.raw, hungarianStem, days[index]);
    }
  }
  return days;
};

/** `added − removed` per word, leaving out words whose count is unchanged. */
export const diffCounts = (
  added: WordCounts,
  removed: WordCounts,
): WordCounts => {
  const delta: WordCounts = new Map(added);
  for (const [word, count] of removed) {
    const value = (delta.get(word) ?? 0) - count;
    if (value === 0) {
      delta.delete(word);
    } else {
      delta.set(word, value);
    }
  }
  return delta;
};

/** The word cloud at offset 0 plus the per-day diffs for sliding the window back in time. */
export type SlidingWordCloud = {
  /** Exclusive UTC end of the offset-0 window (start of tomorrow). */
  windowEnd: Date;
  days: number;
  /** Word counts of the offset-0 window. */
  words: WordCounts;
  /** Step `i` turns the window at offset `i-1` into the one at offset `i`. */
  steps: { offsetDays: number; delta: WordCounts }[];
};

/**
 * Sliding-window word cloud from per-day counts: the cloud of the first `days` days plus one per-day diff for every
 * step the window slides back, up to `maxOffsetDays`. `delta = words(day entering) − words(day leaving)`.
 */
export const buildSlidingWordCloud = (
  perDay: WordCounts[],
  windowEnd: Date,
  days: number,
  maxOffsetDays: number,
): SlidingWordCloud => {
  const words: WordCounts = new Map();
  for (let i = 0; i < days; i++) {
    for (const [word, count] of perDay[i]) {
      words.set(word, (words.get(word) ?? 0) + count);
    }
  }
  // Sliding from offset k to k+1 drops day k and takes in day k+days.
  const steps = Array.from({ length: maxOffsetDays }, (_, k) => ({
    offsetDays: k + 1,
    delta: diffCounts(perDay[k + days], perDay[k]),
  }));
  return { windowEnd, days, words, steps };
};

// Removes up to MAX_SUFFIXES_STRIPPED endings, keeping at least MIN_STEM_LENGTH letters. Accents are left as written.
const stripHungarianSuffixes = (input: string): string => {
  const { exceptions, overrides } = wordLists();
  const fixedStem = overrides.get(input);
  if (fixedStem !== undefined) {
    return fixedStem;
  }
  if (exceptions.has(input)) {
    return input;
  }

  let word = input;
  // Plurals of -a nouns lengthen the vowel (katona -> katonák), so the stem gets its -a back.
  if (word.endsWith('ák') && word.length - 2 >= MIN_STEM_LENGTH) {
    word = `${word.slice(0, -2)}a`;
  }

  const original = word;
  for (let i = 0; i < MAX_SUFFIXES_STRIPPED; i++) {
    const suffix = HUNGARIAN_SUFFIXES.find(
      (s) => word.endsWith(s) && word.length - s.length >= MIN_STEM_LENGTH,
    );
    if (suffix === undefined) {
      break;
    }
    word = word.slice(0, -suffix.length);
  }

  // A long vowel before a removed ending shortens (macskának -> macska), as for the -ák plural above.
  if (word.length !== original.length) {
    if (word.endsWith('á')) {
      word = `${word.slice(0, -1)}a`;
    } else if (word.endsWith('é')) {
      word = `${word.slice(0, -1)}e`;
    }
  }
  return word;
};

/** Counts sorted by frequency, ties in ordinal order, the first `top`. */
export const topWords = (
  counts: WordCounts,
  top: number,
): { word: string; count: number }[] =>
  [...counts]
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, top)
    .map(([word, count]) => ({ word, count }));
