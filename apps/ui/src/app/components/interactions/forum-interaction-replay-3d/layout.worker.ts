/// <reference lib="webworker" />
import { computeLayout } from './layout-core';

interface LayoutRequest {
   reqId: number;
   n: number;
   /** Flattened edge endpoint index pairs: [from0,to0, from1,to1, ...]. */
   edges: Int32Array;
}

addEventListener('message', ({ data }: MessageEvent<LayoutRequest>) => {
   const positions = computeLayout(data.n, data.edges);
   (postMessage as (message: unknown, transfer: Transferable[]) => void)({ reqId: data.reqId, positions }, [
      positions.buffer,
   ]);
});
