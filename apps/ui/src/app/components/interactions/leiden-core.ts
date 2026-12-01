import { LeidenResult } from '@app/types/chart.type';

/**
 * Leiden community detection (Traag, Waltman & van Eck, 2019) optimising modularity on an undirected weighted
 * graph. Shared by the clustering worker and its inline fallback, so it stays free of Three.js and Angular.
 *
 * Each level runs a queue-based fast local move, refines every community into well-connected sub-communities,
 * and aggregates the refined communities into the nodes of the next level, starting that level from the
 * unrefined partition. It stops when a local move leaves every node in its own community. A seeded RNG keeps
 * the result stable for the same graph, so toggling the view does not reshuffle the clusters.
 */

type Graph = {
   n: number;
   /** CSR adjacency: neighbours of v are targets[offsets[v]..offsets[v+1]). Self-loops are kept apart. */
   offsets: Int32Array;
   targets: Int32Array;
   weights: Float64Array;
   /** Self-loop weight per node (internal weight of an aggregated community). */
   self: Float64Array;
   /** Weighted degree per node, self-loops counted twice. */
   strength: Float64Array;
   /** Sum of all strengths (twice the total edge weight). */
   m2: number;
};

const EPS = 1e-12;
const MAX_LEVELS = 32;

export function runLeiden(
   n: number,
   edges: Int32Array,
   weights: Float32Array,
   resolution = 1,
   seed = 42,
): LeidenResult {
   if (n === 0) {
      return { membership: new Int32Array(0), sizes: [], modularity: 0 };
   }
   const rand = mulberry32(seed);
   const base = fromEdgeList(n, edges, weights);
   if (base.m2 <= 0) {
      return finalize(base, identity(n), resolution);
   }

   // membership[i]: node of the current level that original node i belongs to.
   const membership = identity(n);
   let graph = base;
   let partition = identity(graph.n);

   for (let level = 0; level < MAX_LEVELS; level++) {
      fastLocalMove(graph, partition, resolution, rand);
      const communityCount = renumber(partition);
      if (communityCount === graph.n) {
         break;
      }
      const refined = refine(graph, partition, resolution, rand);
      const refinedCount = renumber(refined);
      if (refinedCount === graph.n) {
         // Refinement split everything back into singletons: aggregation cannot shrink the graph any further.
         break;
      }
      const next = aggregate(graph, refined, refinedCount);
      const nextPartition = new Int32Array(refinedCount);
      for (let v = 0; v < graph.n; v++) {
         nextPartition[refined[v]] = partition[v];
      }
      for (let i = 0; i < n; i++) {
         membership[i] = refined[membership[i]];
      }
      graph = next;
      partition = nextPartition;
   }

   const result = new Int32Array(n);
   for (let i = 0; i < n; i++) {
      result[i] = partition[membership[i]];
   }
   return finalize(base, result, resolution);
}

/** Moves nodes greedily to the neighbouring community with the best modularity gain until none improves. */
function fastLocalMove(g: Graph, comm: Int32Array, gamma: number, rand: () => number): void {
   const { n, offsets, targets, weights, strength, m2 } = g;
   const total = new Float64Array(n);
   const size = new Int32Array(n);
   for (let v = 0; v < n; v++) {
      total[comm[v]] += strength[v];
      size[comm[v]]++;
   }
   // Lazily cleaned stack of community ids that may be empty.
   const empty: number[] = [];
   for (let c = 0; c < n; c++) {
      if (size[c] === 0) empty.push(c);
   }

   const queue = shuffled(n, rand);
   const queued = new Uint8Array(n).fill(1);
   let head = 0;
   let length = n;

   const linkWeight = new Float64Array(n);
   const seen = new Int32Array(n).fill(-1);
   const neighbourComms = new Int32Array(n);
   // A node can be visited many times, so the marker is a visit counter rather than the node id.
   let visit = 0;

   while (length > 0) {
      visit++;
      const v = queue[head];
      head = (head + 1) % n;
      length--;
      queued[v] = 0;

      const current = comm[v];
      const kv = strength[v];
      let count = 0;
      for (let e = offsets[v]; e < offsets[v + 1]; e++) {
         const c = comm[targets[e]];
         if (seen[c] !== visit) {
            seen[c] = visit;
            linkWeight[c] = 0;
            neighbourComms[count++] = c;
         }
         linkWeight[c] += weights[e];
      }

      total[current] -= kv;
      size[current]--;
      if (size[current] === 0) empty.push(current);

      let best = current;
      let bestGain = (seen[current] === visit ? linkWeight[current] : 0) - (gamma * kv * total[current]) / m2;
      for (let i = 0; i < count; i++) {
         const c = neighbourComms[i];
         const gain = linkWeight[c] - (gamma * kv * total[c]) / m2;
         if (gain > bestGain + EPS) {
            best = c;
            bestGain = gain;
         }
      }
      if (bestGain < -EPS) {
         // Staying alone (gain 0) beats every neighbour.
         if (size[current] === 0) {
            best = current;
         } else {
            while (empty.length && size[empty[empty.length - 1]] !== 0) empty.pop();
            best = empty.pop() ?? current;
         }
      }

      total[best] += kv;
      size[best]++;
      comm[v] = best;

      if (best !== current) {
         for (let e = offsets[v]; e < offsets[v + 1]; e++) {
            const u = targets[e];
            if (!queued[u] && comm[u] !== best) {
               queued[u] = 1;
               queue[(head + length) % n] = u;
               length++;
            }
         }
      }
   }
}

/**
 * Splits each community into well-connected sub-communities: singleton nodes merge only into sub-communities of
 * their own community, and only when both are well connected to the rest of it.
 */
function refine(g: Graph, comm: Int32Array, gamma: number, rand: () => number): Int32Array {
   const { n, offsets, targets, weights, strength, m2 } = g;
   const refined = identity(n);
   const refinedTotal = Float64Array.from(strength);
   const commTotal = new Float64Array(n);
   for (let v = 0; v < n; v++) {
      commTotal[comm[v]] += strength[v];
   }
   // External weight of each refined community towards the rest of its community; starts per node.
   const external = new Float64Array(n);
   for (let v = 0; v < n; v++) {
      for (let e = offsets[v]; e < offsets[v + 1]; e++) {
         if (comm[targets[e]] === comm[v]) external[v] += weights[e];
      }
   }
   const singleton = new Uint8Array(n).fill(1);

   const linkWeight = new Float64Array(n);
   const seen = new Int32Array(n).fill(-1);
   const candidates = new Int32Array(n);

   const order = shuffled(n, rand);
   for (let i = 0; i < n; i++) {
      const v = order[i];
      if (!singleton[v]) continue;
      const c = comm[v];
      const kv = strength[v];
      const rest = commTotal[c];
      if (external[v] < (gamma * kv * (rest - kv)) / m2) continue;

      let count = 0;
      for (let e = offsets[v]; e < offsets[v + 1]; e++) {
         const u = targets[e];
         if (comm[u] !== c) continue;
         const r = refined[u];
         if (seen[r] !== v) {
            seen[r] = v;
            linkWeight[r] = 0;
            candidates[count++] = r;
         }
         linkWeight[r] += weights[e];
      }

      refinedTotal[v] = 0;
      let best = v;
      let bestGain = 0;
      for (let j = 0; j < count; j++) {
         const r = candidates[j];
         const kr = refinedTotal[r];
         if (external[r] < (gamma * kr * (rest - kr)) / m2) continue;
         const gain = linkWeight[r] - (gamma * kv * kr) / m2;
         if (gain > bestGain + EPS) {
            best = r;
            bestGain = gain;
         }
      }

      if (best === v) {
         refinedTotal[v] = kv;
         continue;
      }
      refined[v] = best;
      refinedTotal[best] += kv;
      external[best] += external[v] - 2 * linkWeight[best];
      singleton[v] = 0;
      singleton[best] = 0;
   }
   return refined;
}

/** Collapses every community of `comm` (numbered 0..count-1) into one node of a new graph. */
function aggregate(g: Graph, comm: Int32Array, count: number): Graph {
   const self = new Float64Array(count);
   const pairs = new Map<number, number>();
   for (let v = 0; v < g.n; v++) {
      const a = comm[v];
      self[a] += g.self[v];
      for (let e = g.offsets[v]; e < g.offsets[v + 1]; e++) {
         const u = g.targets[e];
         if (u < v) continue;
         const b = comm[u];
         if (a === b) {
            self[a] += g.weights[e];
         } else {
            const key = a < b ? a * count + b : b * count + a;
            pairs.set(key, (pairs.get(key) ?? 0) + g.weights[e]);
         }
      }
   }
   return fromPairs(count, pairs, self);
}

function fromEdgeList(n: number, edges: Int32Array, weights: Float32Array): Graph {
   const pairs = new Map<number, number>();
   const edgeCount = Math.min(edges.length >> 1, weights.length);
   for (let e = 0; e < edgeCount; e++) {
      const a = edges[e * 2];
      const b = edges[e * 2 + 1];
      const w = weights[e];
      if (a === b || !(w > 0) || a < 0 || b < 0 || a >= n || b >= n) continue;
      const key = a < b ? a * n + b : b * n + a;
      pairs.set(key, (pairs.get(key) ?? 0) + w);
   }
   return fromPairs(n, pairs, new Float64Array(n));
}

/** Builds the CSR graph from unique undirected pairs keyed `min * n + max`. */
function fromPairs(n: number, pairs: Map<number, number>, self: Float64Array): Graph {
   const degree = new Int32Array(n + 1);
   pairs.forEach((_, key) => {
      degree[Math.floor(key / n)]++;
      degree[key % n]++;
   });
   const offsets = new Int32Array(n + 1);
   for (let v = 0; v < n; v++) {
      offsets[v + 1] = offsets[v] + degree[v];
   }
   const cursor = offsets.slice(0, n);
   const targets = new Int32Array(offsets[n]);
   const weights = new Float64Array(offsets[n]);
   const strength = new Float64Array(n);
   pairs.forEach((w, key) => {
      const a = Math.floor(key / n);
      const b = key % n;
      targets[cursor[a]] = b;
      weights[cursor[a]++] = w;
      targets[cursor[b]] = a;
      weights[cursor[b]++] = w;
      strength[a] += w;
      strength[b] += w;
   });
   let m2 = 0;
   for (let v = 0; v < n; v++) {
      strength[v] += 2 * self[v];
      m2 += strength[v];
   }
   return { n, offsets, targets, weights, self, strength, m2 };
}

/** Renumbers community ids in place to 0..count-1 by size, largest first, and computes the modularity. */
function finalize(g: Graph, comm: Int32Array, gamma: number): LeidenResult {
   const count = renumber(comm);
   const sizes = Array.from({ length: count }, () => 0);
   for (let v = 0; v < g.n; v++) sizes[comm[v]]++;
   const order = sizes.map((_, c) => c).sort((a, b) => sizes[b] - sizes[a] || a - b);
   const rank = new Int32Array(count);
   order.forEach((c, i) => (rank[c] = i));
   for (let v = 0; v < g.n; v++) comm[v] = rank[comm[v]];

   let modularity = 0;
   if (g.m2 > 0) {
      const inner = new Float64Array(count);
      const total = new Float64Array(count);
      for (let v = 0; v < g.n; v++) {
         const c = comm[v];
         total[c] += g.strength[v];
         inner[c] += 2 * g.self[v];
         for (let e = g.offsets[v]; e < g.offsets[v + 1]; e++) {
            if (comm[g.targets[e]] === c) inner[c] += g.weights[e];
         }
      }
      for (let c = 0; c < count; c++) {
         modularity += inner[c] / g.m2 - gamma * (total[c] / g.m2) ** 2;
      }
   }
   return { membership: comm, sizes: order.map((c) => sizes[c]), modularity };
}

/** Renumbers ids in place to 0..count-1 in order of first appearance; returns the count. */
function renumber(comm: Int32Array): number {
   const map = new Map<number, number>();
   for (let i = 0; i < comm.length; i++) {
      let id = map.get(comm[i]);
      if (id === undefined) {
         id = map.size;
         map.set(comm[i], id);
      }
      comm[i] = id;
   }
   return map.size;
}

function identity(n: number): Int32Array {
   const a = new Int32Array(n);
   for (let i = 0; i < n; i++) a[i] = i;
   return a;
}

function shuffled(n: number, rand: () => number): Int32Array {
   const a = identity(n);
   for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
   }
   return a;
}

function mulberry32(seed: number): () => number {
   let state = seed | 0;
   return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
   };
}
