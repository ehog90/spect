import { relaxOverlaps } from './layout-core';

/** Nodes are kept this far apart inside a compacted cluster (about one avatar radius). */
const NODE_RADIUS = 1.9;
/** Empty space left between two cluster spheres. */
const CLUSTER_GAP = 4;
const MAX_PASSES = 300;

/**
 * Rearranges a settled layout so every community becomes its own island: members are drawn in towards their
 * centroid (never past the size a cluster of that many avatars needs), relaxed so no two avatars overlap, and
 * then whole clusters are pushed apart until their spheres no longer touch. Each cluster keeps its inner
 * arrangement and roughly its place in the cloud, so the separated view still resembles the plain one.
 *
 * `positions` is [x0,y0,z0, x1,...] for the nodes 0..n-1, `membership` the community per node (0..count-1).
 * Pure and Three.js-free so it runs in the clustering worker.
 */
export function separateClusters(
   positions: Float32Array,
   membership: Int32Array,
   count: number,
): Float32Array {
   const n = membership.length;
   const out = new Float32Array(n * 3);
   if (n === 0 || count === 0) return out;

   // Members per cluster, as a counting-sort index.
   const size = new Int32Array(count);
   for (let i = 0; i < n; i++) size[membership[i]]++;
   const start = new Int32Array(count + 1);
   for (let c = 0; c < count; c++) start[c + 1] = start[c] + size[c];
   const fill = start.slice(0, count);
   const order = new Int32Array(n);
   for (let i = 0; i < n; i++) order[fill[membership[i]]++] = i;

   const center = new Float64Array(count * 3);
   for (let i = 0; i < n; i++) {
      const c = membership[i];
      center[c * 3] += positions[i * 3];
      center[c * 3 + 1] += positions[i * 3 + 1];
      center[c * 3 + 2] += positions[i * 3 + 2];
   }
   for (let c = 0; c < count; c++) {
      center[c * 3] /= size[c];
      center[c * 3 + 1] /= size[c];
      center[c * 3 + 2] /= size[c];
   }

   // Compact each cluster in its own local frame and measure the sphere it then fills.
   const radius = new Float64Array(count);
   const offsets = new Float32Array(n * 3);
   let local = new Float32Array(0);
   let localRadius = new Float32Array(0);
   for (let c = 0; c < count; c++) {
      const s = size[c];
      if (local.length < s * 3) {
         local = new Float32Array(s * 3);
         localRadius = new Float32Array(s).fill(NODE_RADIUS);
      }
      const distances = new Float64Array(s);
      for (let k = 0; k < s; k++) {
         const i = order[start[c] + k];
         for (let d = 0; d < 3; d++) local[k * 3 + d] = positions[i * 3 + d] - center[c * 3 + d];
         distances[k] = Math.hypot(local[k * 3], local[k * 3 + 1], local[k * 3 + 2]);
      }
      distances.sort();
      const spread = distances[Math.floor((s - 1) * 0.9)];
      // Radius a ball of s avatars needs at roughly 2.4 radii spacing.
      const needed = 2.8 * Math.cbrt(s) * NODE_RADIUS;
      const scale = spread > needed ? needed / spread : 1;
      for (let k = 0; k < s * 3; k++) local[k] *= scale;
      if (s > 1) relaxOverlaps(local, localRadius, s);

      let r = 0;
      for (let k = 0; k < s; k++) {
         const i = order[start[c] + k];
         offsets[i * 3] = local[k * 3];
         offsets[i * 3 + 1] = local[k * 3 + 1];
         offsets[i * 3 + 2] = local[k * 3 + 2];
         r = Math.max(r, Math.hypot(local[k * 3], local[k * 3 + 1], local[k * 3 + 2]));
      }
      radius[c] = r + NODE_RADIUS;
   }

   // Push overlapping cluster spheres apart; the lighter (smaller) one moves more.
   const mass = radius.map((r) => r * r * r);
   const GOLDEN = Math.PI * (3 - Math.sqrt(5));
   for (let pass = 0; pass < MAX_PASSES; pass++) {
      let moved = false;
      for (let a = 0; a < count; a++) {
         for (let b = a + 1; b < count; b++) {
            const min = radius[a] + radius[b] + CLUSTER_GAP;
            let dx = center[a * 3] - center[b * 3];
            let dy = center[a * 3 + 1] - center[b * 3 + 1];
            let dz = center[a * 3 + 2] - center[b * 3 + 2];
            if (Math.abs(dx) >= min || Math.abs(dy) >= min || Math.abs(dz) >= min) continue;
            let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist >= min) continue;
            if (dist < 1e-6) {
               // Coincident centres: a deterministic direction keeps the result stable.
               const theta = GOLDEN * (a + b);
               dx = Math.cos(theta);
               dy = ((a * 7 + b) % 5) / 5 - 0.4;
               dz = Math.sin(theta);
               dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            }
            const push = (min - dist) / dist;
            const shareA = mass[b] / (mass[a] + mass[b]);
            const shareB = 1 - shareA;
            center[a * 3] += dx * push * shareA;
            center[a * 3 + 1] += dy * push * shareA;
            center[a * 3 + 2] += dz * push * shareA;
            center[b * 3] -= dx * push * shareB;
            center[b * 3 + 1] -= dy * push * shareB;
            center[b * 3 + 2] -= dz * push * shareB;
            moved = true;
         }
      }
      if (!moved) break;
   }

   // Re-centre the arrangement on the origin, where the camera frames it.
   let mx = 0;
   let my = 0;
   let mz = 0;
   for (let i = 0; i < n; i++) {
      const c = membership[i];
      out[i * 3] = center[c * 3] + offsets[i * 3];
      out[i * 3 + 1] = center[c * 3 + 1] + offsets[i * 3 + 1];
      out[i * 3 + 2] = center[c * 3 + 2] + offsets[i * 3 + 2];
      mx += out[i * 3];
      my += out[i * 3 + 1];
      mz += out[i * 3 + 2];
   }
   mx /= n;
   my /= n;
   mz /= n;
   for (let i = 0; i < n; i++) {
      out[i * 3] -= mx;
      out[i * 3 + 1] -= my;
      out[i * 3 + 2] -= mz;
   }
   return out;
}
