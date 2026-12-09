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
   /** The scale the next layout of the same box should try first: the one that fitted, or a bit more if it left room. */
   scale?: number;
};

/** One layout of an on-screen cloud, sent to the layout worker. */
export type WordCloudFrameRequest = {
   words: WordCount[];
   /** Width of each word in `em` units, measured on the main thread where the webfont is loaded. */
   widths: Record<string, number>;
   /** Width of the host, in steps. */
   width: number;
   /** Total height of the host when it is fixed, search row included; null when the height follows the words. */
   height: number | null;
};

export type WordCloudWorkerMessage =
   | { type: 'layout'; client: number; request: WordCloudFrameRequest }
   | { type: 'dispose'; client: number };

export type WordCloudWorkerResult = { client: number; layout: WordCloudLayout | null };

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
