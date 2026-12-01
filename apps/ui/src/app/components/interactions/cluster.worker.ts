/// <reference lib="webworker" />
import { ClusterWorkerRequest, ClusterWorkerResponse } from '@app/types/chart.type';
import { separateClusters } from './cluster-separation';
import { runLeiden } from './leiden-core';

const send = postMessage as (message: ClusterWorkerResponse, transfer: Transferable[]) => void;

addEventListener('message', ({ data }: MessageEvent<ClusterWorkerRequest>) => {
   if (data.kind === 'leiden') {
      const result = runLeiden(data.n, data.edges, data.weights, data.resolution);
      send({ kind: 'leiden', reqId: data.reqId, ...result }, [result.membership.buffer]);
   } else {
      const positions = separateClusters(data.positions, data.membership, data.count);
      send({ kind: 'separate', reqId: data.reqId, positions }, [positions.buffer]);
   }
});
