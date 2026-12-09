export type GifColor = [number, number, number];

export type GifStart = {
   width: number;
   height: number;
   background: GifColor;
   foreground: GifColor;
   /** Gray levels between the background and the text color; fewer levels make a smaller file. */
   levels: number;
};

export type GifWorkerMessage =
   | ({ type: 'start' } & GifStart)
   | { type: 'frame'; rgba: ArrayBuffer; time: number }
   | { type: 'finish'; endTime: number; holdMs: number };

export type GifWorkerResult = { type: 'done'; blob: Blob } | { type: 'error' };

/** One cell of the size × frame rate matrix. */
export type GifQuality = {
   maxWidth: number;
   fps: number;
   /** Gray levels, by size: a small picture needs fewer. */
   levels: number;
};
