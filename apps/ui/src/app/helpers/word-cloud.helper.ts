import { SlidingWordCloud, WordCount } from '@app/types/word-cloud.type';
import { normalizeSearchText } from '@helpers/chronology.helper';

/** Words drawn in an on-screen cloud. */
export const WORD_CLOUD_MAX_WORDS = 80;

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

/**
 * The counts of a sliding-window cloud at any offset. It keeps the counts of the last offset asked for and applies
 * only the diffs between that and the next one, so dragging or playing costs one diff per day moved.
 */
export class SlidingWordCounts {
   private readonly counts: Map<string, number>;
   /** `deltas[k - 1]` turns offset `k - 1` into offset `k`. */
   private readonly deltas: Record<string, number>[];
   private offset = 0;

   constructor(cloud: SlidingWordCloud) {
      this.counts = new Map(Object.entries(cloud.words));
      this.deltas = [...cloud.steps]
         .sort((a, b) => a.offsetDays - b.offsetDays)
         .map((step) => step.delta);
   }

   public get maxOffset(): number {
      return this.deltas.length;
   }

   /** The words with a positive count in the window `offset` days back. */
   public at(offset: number): Record<string, number> {
      const target = Math.min(this.maxOffset, Math.max(0, Math.round(offset)));
      while (this.offset < target) {
         this.apply(this.deltas[this.offset], 1);
         this.offset++;
      }
      while (this.offset > target) {
         this.offset--;
         this.apply(this.deltas[this.offset], -1);
      }
      const result: Record<string, number> = {};
      for (const [word, count] of this.counts) {
         if (count > 0) {
            result[word] = count;
         }
      }
      return result;
   }

   // Words that reach 0 are kept at 0, so sliding back over them adds up exactly again.
   private apply(delta: Record<string, number>, sign: 1 | -1) {
      for (const [word, change] of Object.entries(delta)) {
         this.counts.set(word, (this.counts.get(word) ?? 0) + sign * change);
      }
   }
}
