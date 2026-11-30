export type WordCount = {
   word: string;
   count: number;
};

export type PlacedWord = WordCount & {
   x: number;
   y: number;
   fontSize: number;
   angle: number;
   opacity: number;
};

/** How a word cloud view draws its words: packed into a cloud, or as bars ranked by count. */
export type WordCloudMode = 'cloud' | 'chart';

export type WordCloudLayout = {
   words: PlacedWord[];
   viewBox: string;
   width: number;
   height: number;
};

/** One day of sliding back: turns the window at offset `offsetDays - 1` into the one at `offsetDays`. */
export type SlidingWordCloudStep = {
   offsetDays: number;
   /** Signed change per word (entering day minus leaving day); unchanged words are left out. */
   delta: Record<string, number>;
};

/** Body of `GET /api/comments/by-user/{userId}/word-cloud/sliding`. */
export type SlidingWordCloud = {
   /** End of the window at offset 0, exclusive: the start of tomorrow (UTC). */
   windowEnd: string;
   days: number;
   /** The cloud at offset 0. */
   words: Record<string, number>;
   steps: SlidingWordCloudStep[];
};
