import { Signal, effect, signal } from '@angular/core';
import { ClusterWorkerRequest, ClusterWorkerResponse, LeidenResult } from '@app/types/chart.type';
import { CampAnalysis, RelationMaps } from '@app/types/vote.type';
import { separateClusters } from './cluster-separation';
import { findCamps } from './interaction-analysis';
import { runLeiden } from './leiden-core';

type Job = { request: ClusterWorkerRequest; resolve: (response: ClusterWorkerResponse) => void };

/** One worker serves every chart on screen; `undefined` until first needed, `null` when workers are unavailable. */
let sharedWorker: Worker | null | undefined;
const jobs = new Map<number, Job>();
let nextReqId = 1;

function getWorker(): Worker | null {
   if (sharedWorker !== undefined) {
      return sharedWorker;
   }
   try {
      sharedWorker =
         typeof Worker === 'undefined' ? null : new Worker(new URL('./cluster.worker', import.meta.url));
   } catch {
      sharedWorker = null;
   }
   if (sharedWorker) {
      sharedWorker.onmessage = ({ data }: MessageEvent<ClusterWorkerResponse>) => {
         const job = jobs.get(data.reqId);
         jobs.delete(data.reqId);
         job?.resolve(data);
      };
      // A worker that fails (for example it could not be loaded) is given up; pending and later jobs run inline.
      sharedWorker.onerror = () => {
         sharedWorker?.terminate();
         sharedWorker = null;
         const pending = [...jobs.values()];
         jobs.clear();
         pending.forEach(runInline);
      };
   }
   return sharedWorker;
}

function runInline({ request, resolve }: Job): void {
   if (request.kind === 'leiden') {
      const result = runLeiden(request.n, request.edges, request.weights, request.resolution);
      resolve({ kind: 'leiden', reqId: request.reqId, ...result });
   } else if (request.kind === 'camps') {
      resolve({ kind: 'camps', reqId: request.reqId, camps: findCamps(request.relations) });
   } else {
      const positions = separateClusters(request.positions, request.membership, request.count);
      resolve({ kind: 'separate', reqId: request.reqId, positions });
   }
}

/**
 * Runs a job off the main thread. Inputs are copied to the worker (not transferred), so a job can still run
 * inline if the worker dies mid-way.
 */
function run(request: ClusterWorkerRequest): Promise<ClusterWorkerResponse> {
   return new Promise((resolve) => {
      const job: Job = { request, resolve };
      const worker = getWorker();
      if (!worker) {
         runInline(job);
         return;
      }
      jobs.set(request.reqId, job);
      worker.postMessage(request);
   });
}

/** Leiden communities of an undirected weighted graph over the nodes 0..n-1. */
export async function detectCommunities(
   n: number,
   edges: Int32Array,
   weights: Float32Array,
   resolution = 1,
): Promise<LeidenResult> {
   const response = await run({ kind: 'leiden', reqId: nextReqId++, n, edges, weights, resolution });
   if (response.kind !== 'leiden') throw new Error('Unexpected cluster worker response');
   return { membership: response.membership, sizes: response.sizes, modularity: response.modularity };
}

/** One island per community from a settled layout; see `separateClusters`. */
export async function separateCommunities(
   positions: Float32Array,
   membership: Int32Array,
   count: number,
): Promise<Float32Array> {
   const response = await run({ kind: 'separate', reqId: nextReqId++, positions, membership, count });
   if (response.kind !== 'separate') throw new Error('Unexpected cluster worker response');
   return response.positions;
}

/**
 * The camps of the relations, see `findCamps`. The previous ones stay until the new ones are ready, and unchanged
 * camps keep the same object. Call in an injection context.
 */
export function campsSignal(relations: Signal<RelationMaps | null>): Signal<CampAnalysis | null> {
   const camps = signal<CampAnalysis | null>(null, {
      equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
   });
   effect((onCleanup) => {
      const data = relations();
      if (!data) {
         camps.set(null);
         return;
      }
      let stale = false;
      onCleanup(() => (stale = true));
      // Only the maps: the rest of the input is not needed in the worker.
      const { upvotesByVoter, downvotesByVoter, repliesByReplier } = data;
      run({
         kind: 'camps',
         reqId: nextReqId++,
         relations: { upvotesByVoter, downvotesByVoter, repliesByReplier },
      }).then((response) => {
         if (!stale && response.kind === 'camps') camps.set(response.camps);
      });
   });
   return camps.asReadonly();
}
