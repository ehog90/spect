import {
   WordCloudFrameRequest,
   WordCloudLayout,
   WordCloudWorkerMessage,
   WordCloudWorkerResult,
} from '@app/types/word-cloud.type';
import { WordCloudFrameLayouter } from '@helpers/word-cloud-frame.helper';

/** One worker serves every cloud on screen; `undefined` until first needed, `null` when workers are unavailable. */
let sharedWorker: Worker | null | undefined;
const clients = new Map<number, WordCloudLayoutClient>();
let nextClientId = 1;

function getWorker(): Worker | null {
   if (sharedWorker !== undefined) {
      return sharedWorker;
   }
   try {
      sharedWorker =
         typeof Worker === 'undefined'
            ? null
            : new Worker(new URL('./word-cloud-layout.worker', import.meta.url));
   } catch {
      sharedWorker = null;
   }
   if (sharedWorker) {
      sharedWorker.onmessage = ({ data }: MessageEvent<WordCloudWorkerResult>) =>
         clients.get(data.client)?.receive(data.layout);
      // A worker that fails (for example it could not be loaded) is given up; the clouds lay out inline from then on.
      sharedWorker.onerror = () => {
         sharedWorker?.terminate();
         sharedWorker = null;
         clients.forEach((client) => client.retryInline());
      };
   }
   return sharedWorker;
}

/**
 * Lays out the frames of one cloud off the main thread. Only one request is in flight at a time; newer ones wait,
 * and only the latest of them is sent, so a fast playback skips the frames it would not show anyway.
 */
export class WordCloudLayoutClient {
   private readonly id = nextClientId++;
   private inFlight: WordCloudFrameRequest | null = null;
   private pending: WordCloudFrameRequest | null = null;
   private inline: WordCloudFrameLayouter | null = null;

   constructor(private readonly onLayout: (layout: WordCloudLayout | null) => void) {
      clients.set(this.id, this);
   }

   public request(request: WordCloudFrameRequest) {
      if (this.inFlight) {
         this.pending = request;
      } else {
         this.send(request);
      }
   }

   public dispose() {
      clients.delete(this.id);
      this.pending = null;
      this.inFlight = null;
      sharedWorker?.postMessage({ type: 'dispose', client: this.id } satisfies WordCloudWorkerMessage);
   }

   /** @internal Called with the worker's answer. */
   public receive(layout: WordCloudLayout | null) {
      this.inFlight = null;
      this.onLayout(layout);
      const next = this.pending;
      this.pending = null;
      if (next) {
         this.send(next);
      }
   }

   /** @internal Called when the worker failed: the request it lost is laid out here instead. */
   public retryInline() {
      const lost = this.pending ?? this.inFlight;
      this.inFlight = null;
      this.pending = null;
      if (lost) {
         this.send(lost);
      }
   }

   private send(request: WordCloudFrameRequest) {
      const worker = getWorker();
      if (!worker) {
         this.inline ??= new WordCloudFrameLayouter();
         this.onLayout(this.inline.layout(request));
         return;
      }
      this.inFlight = request;
      worker.postMessage({ type: 'layout', client: this.id, request } satisfies WordCloudWorkerMessage);
   }
}
