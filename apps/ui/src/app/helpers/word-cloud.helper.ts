import { WordCount } from '@app/types/word-cloud.type';
import { normalizeSearchText } from '@helpers/chronology.helper';

/** Returns the most frequent words first; stop words are already filtered out by the backend. */
export function topWordCounts(counts: Record<string, number>, limit: number): WordCount[] {
   return Object.entries(counts)
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'hu'))
      .slice(0, limit);
}

/** Compares against an already normalized query, so diacritics and case do not matter. */
export function isWordCloudMatch(word: string, normalizedQuery: string): boolean {
   return normalizedQuery.length > 0 && normalizeSearchText(word).includes(normalizedQuery);
}
