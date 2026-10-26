/**
 * Flat-array force-directed layout shared by the component (synchronous
 * fallback) and the web worker. Kept free of Three.js so the worker bundle
 * stays tiny. Positions are interleaved [x0,y0,z0, x1,y1,z1, ...], length 3n.
 *
 * The math mirrors a Fruchterman–Reingold pass: Fibonacci-sphere seeding,
 * O(n²) repulsion, per-edge attraction, cooling temperature and a weak pull
 * toward the origin. It also returns each node's nearest-neighbour distance
 * (local density) so the caller can size sprites to avoid collisions.
 */
export interface LayoutResult {
   positions: Float32Array;
   /** Distance from each node to its closest neighbour, length n. */
   neighborDist: Float32Array;
}

export function computeLayout(n: number, edges: Int32Array): LayoutResult {
   const pos = new Float32Array(n * 3);
   const GOLDEN = Math.PI * (3 - Math.sqrt(5));
   for (let i = 0; i < n; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / n);
      const theta = GOLDEN * i;
      pos[i * 3] = Math.cos(theta) * Math.sin(phi) * 24;
      pos[i * 3 + 1] = Math.cos(phi) * 24;
      pos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * 24;
   }
   if (n < 2) {
      return { positions: pos, neighborDist: new Float32Array(n).fill(48) };
   }

   const k = 14;
   const iterations = Math.max(50, Math.min(320, Math.round(80000 / Math.max(1, n))));
   let temp = k * 1.5;
   const fx = new Float32Array(n);
   const fy = new Float32Array(n);
   const fz = new Float32Array(n);
   const edgeCount = edges.length >> 1;

   for (let step = 0; step < iterations; step++) {
      fx.fill(0);
      fy.fill(0);
      fz.fill(0);

      for (let i = 0; i < n; i++) {
         const ax = pos[i * 3];
         const ay = pos[i * 3 + 1];
         const az = pos[i * 3 + 2];
         for (let j = i + 1; j < n; j++) {
            let dx = ax - pos[j * 3];
            let dy = ay - pos[j * 3 + 1];
            let dz = az - pos[j * 3 + 2];
            let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist < 0.05) {
               dx = Math.random() - 0.5;
               dy = Math.random() - 0.5;
               dz = Math.random() - 0.5;
               dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.05;
            }
            const s = (k * k) / (dist * dist);
            dx *= s;
            dy *= s;
            dz *= s;
            fx[i] += dx;
            fy[i] += dy;
            fz[i] += dz;
            fx[j] -= dx;
            fy[j] -= dy;
            fz[j] -= dz;
         }
      }

      for (let e = 0; e < edgeCount; e++) {
         const a = edges[e * 2];
         const b = edges[e * 2 + 1];
         let dx = pos[a * 3] - pos[b * 3];
         let dy = pos[a * 3 + 1] - pos[b * 3 + 1];
         let dz = pos[a * 3 + 2] - pos[b * 3 + 2];
         const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.05;
         const s = dist / k;
         dx *= s;
         dy *= s;
         dz *= s;
         fx[a] -= dx;
         fy[a] -= dy;
         fz[a] -= dz;
         fx[b] += dx;
         fy[b] += dy;
         fz[b] += dz;
      }

      for (let i = 0; i < n; i++) {
         const flen = Math.sqrt(fx[i] * fx[i] + fy[i] * fy[i] + fz[i] * fz[i]) || 1;
         const scale = Math.min(flen, temp) / flen;
         pos[i * 3] = (pos[i * 3] + fx[i] * scale) * 0.988;
         pos[i * 3 + 1] = (pos[i * 3 + 1] + fy[i] * scale) * 0.988;
         pos[i * 3 + 2] = (pos[i * 3 + 2] + fz[i] * scale) * 0.988;
      }
      temp = Math.max(k * 0.1, temp * 0.985);
   }

   // Nearest-neighbour distance on the settled layout (local density).
   const neighborDist = new Float32Array(n);
   for (let i = 0; i < n; i++) {
      const ax = pos[i * 3];
      const ay = pos[i * 3 + 1];
      const az = pos[i * 3 + 2];
      let best = Infinity;
      for (let j = 0; j < n; j++) {
         if (j === i) continue;
         const dx = ax - pos[j * 3];
         const dy = ay - pos[j * 3 + 1];
         const dz = az - pos[j * 3 + 2];
         const d2 = dx * dx + dy * dy + dz * dz;
         if (d2 < best) best = d2;
      }
      neighborDist[i] = Math.sqrt(best);
   }

   return { positions: pos, neighborDist };
}
