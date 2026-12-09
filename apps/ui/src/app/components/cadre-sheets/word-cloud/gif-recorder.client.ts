import { GifStart, GifWorkerMessage, GifWorkerResult } from '@app/types/gif.type';
import { GifAccumulator } from './gif-encoder';

/**
 * Records one GIF off the main thread: every captured frame is handed to a worker, which quantizes it at once and
 * encodes the whole at the end. Without workers the same is done inline.
 */
export class GifRecorderClient {
   private worker: Worker | null = null;
   private inline: GifAccumulator | null = null;
   private resolve: ((blob: Blob) => void) | null = null;
   private reject: ((error: Error) => void) | null = null;

   constructor(start: GifStart) {
      try {
         this.worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./gif-encoder.worker', import.meta.url));
      } catch {
         this.worker = null;
      }
      if (this.worker) {
         this.worker.onmessage = ({ data }: MessageEvent<GifWorkerResult>) => {
            if (data.type === 'done') {
               this.resolve?.(data.blob);
            } else {
               this.reject?.(new Error('GIF encoding failed'));
            }
            this.dispose();
         };
         this.worker.onerror = () => {
            this.reject?.(new Error('GIF worker failed'));
            this.dispose();
         };
         this.post({ type: 'start', ...start });
      } else {
         this.inline = new GifAccumulator(start.width, start.height, start.background, start.foreground, start.levels);
      }
   }

   public add(rgba: Uint8ClampedArray, time: number) {
      if (this.worker) {
         // The pixels are moved to the worker, not copied.
         const buffer = rgba.buffer as ArrayBuffer;
         this.post({ type: 'frame', rgba: buffer, time }, [buffer]);
      } else {
         this.inline?.add(rgba, time);
      }
   }

   public finish(endTime: number, holdMs: number): Promise<Blob> {
      if (!this.worker) {
         const blob = this.inline?.finish(endTime, holdMs);
         return blob ? Promise.resolve(blob) : Promise.reject(new Error('Nothing recorded'));
      }
      return new Promise<Blob>((resolve, reject) => {
         this.resolve = resolve;
         this.reject = reject;
         this.post({ type: 'finish', endTime, holdMs });
      });
   }

   public dispose() {
      this.worker?.terminate();
      this.worker = null;
      this.inline = null;
   }

   private post(message: GifWorkerMessage, transfer: Transferable[] = []) {
      this.worker?.postMessage(message, transfer);
   }
}
