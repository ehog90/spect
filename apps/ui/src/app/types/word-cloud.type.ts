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

export type WordCloudLayout = {
   words: PlacedWord[];
   viewBox: string;
   width: number;
   height: number;
};
