import { Injectable, signal } from '@angular/core';

/** Counts per lane for one bucket or bar, indexed like the histogram lanes. */
export type ActivityLaneCounts = number[];

/**
 * Shares the bar scale between the histograms of one screen, so every card is drawn against the same
 * per-lane maximum. Histograms report their raw buckets; the maximum is the largest bar that any reported
 * card would draw at the requested step.
 */
@Injectable()
export class ActivityScaleService {
   private readonly reports = signal<ReadonlyMap<string, ReadonlyMap<number, ActivityLaneCounts>>>(new Map());

   public report(id: string, counts: ReadonlyMap<number, ActivityLaneCounts> | null): void {
      this.reports.update((all) => {
         const next = new Map(all);
         if (counts) {
            next.set(id, counts);
         } else {
            next.delete(id);
         }
         return next;
      });
   }

   /** Largest bar value per lane over all reported cards, for bars spanning `[start, end)` at `step` ms. */
   public maxima(start: number, end: number, step: number, laneCount: number): ActivityLaneCounts {
      const result = new Array<number>(laneCount).fill(0);
      for (const counts of this.reports().values()) {
         const bars = new Map<number, ActivityLaneCounts>();
         for (const [bucket, laneCounts] of counts) {
            if (bucket < start || bucket >= end) {
               continue;
            }
            const index = Math.floor((bucket - start) / step);
            const bar = bars.get(index) ?? new Array<number>(laneCount).fill(0);
            for (let li = 0; li < laneCount; li++) {
               bar[li] += laneCounts[li] ?? 0;
            }
            bars.set(index, bar);
         }
         for (const bar of bars.values()) {
            for (let li = 0; li < laneCount; li++) {
               result[li] = Math.max(result[li], bar[li]);
            }
         }
      }
      return result;
   }
}
