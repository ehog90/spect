/// <reference lib="webworker" />
import { GifWorkerMessage, GifWorkerResult } from '@app/types/gif.type';
import { GifAccumulator } from './gif-encoder';

let accumulator: GifAccumulator | null = null;

addEventListener('message', ({ data }: MessageEvent<GifWorkerMessage>) => {
   try {
      if (data.type === 'start') {
         accumulator = new GifAccumulator(data.width, data.height, data.background, data.foreground, data.levels);
      } else if (data.type === 'frame') {
         accumulator?.add(new Uint8ClampedArray(data.rgba), data.time);
      } else if (accumulator) {
         const blob = accumulator.finish(data.endTime, data.holdMs);
         accumulator = null;
         postMessage({ type: 'done', blob } satisfies GifWorkerResult);
      }
   } catch {
      accumulator = null;
      postMessage({ type: 'error' } satisfies GifWorkerResult);
   }
});
