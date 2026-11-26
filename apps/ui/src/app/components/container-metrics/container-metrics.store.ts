import { Injectable, signal } from '@angular/core';
import type {
   ContainerMetricsSnapshot,
   ContainerSample,
   ContainerState,
   MetricsCycle,
   ServiceUsage,
} from '@app/types/container-metrics.type';
import type { ContainerMetricsMessage } from '@app/types/live.type';
import { addUsage, computeRates, emptyUsage, replicaUsageOf } from '@helpers/container-metrics.helper';

const DEFAULT_INTERVAL_MS = 30_000;
/** History kept for the trend chart, measured back from the newest sample. */
const CYCLE_RETENTION_MS = 60 * 60_000;
/** Samples per container kept for the replica sparklines. */
const SAMPLE_HISTORY = 40;
/** A collection cycle arrives as a burst of messages; changes are published once the burst is over. */
const FLUSH_DELAY_MS = 150;

/**
 * Turns the stream of per-container samples into per-container state (with byte rates from consecutive cumulative
 * counters) and a short history of collection cycles. It is plain data plus one `snapshot` signal that changes
 * at most once per message burst, so the page and its charts re-render once per collection cycle instead of once
 * per container.
 */
@Injectable()
export class ContainerMetricsStore {
   private readonly states = new Map<string, ContainerState>();
   private readonly cycles = new Map<number, MetricsCycle>();
   private flushTimer: ReturnType<typeof setTimeout> | null = null;
   private version = 0;

   private readonly _snapshot = signal<ContainerMetricsSnapshot>({
      version: 0,
      containers: [],
      cycles: [],
      intervalMs: DEFAULT_INTERVAL_MS,
   });

   public readonly snapshot = this._snapshot.asReadonly();

   public ingest(message: ContainerMetricsMessage): void {
      const key = `${message.serviceName}/${message.replicaIndex}`;
      const ts = Date.parse(message.collectedAt);
      if (!Number.isFinite(ts)) return;

      const prev = this.states.get(key);
      // Replays (on re-joining the room) and out-of-order samples carry nothing new.
      if (prev && ts <= prev.ts) return;

      const sameContainer = prev?.message.containerId === message.containerId;
      const rates = sameContainer ? computeRates(prev.message, message, (ts - prev.ts) / 1000) : null;
      const sample: ContainerSample = {
         t: ts,
         cpu: message.cpuUsagePercent,
         memory: message.memoryUsageBytes,
      };
      const history = sameContainer ? [...prev.history.slice(-(SAMPLE_HISTORY - 1)), sample] : [sample];

      this.states.set(key, { key, message, ts, rates, history });
      this.addToCycle(
         ts,
         message.serviceName,
         replicaUsageOf(message.cpuUsagePercent, message.memoryUsageBytes, rates),
      );
      this.scheduleFlush();
   }

   /**
    * Adds earlier cycles (from the history endpoint) in front of the live ones, so the charts start with the last
    * hour instead of an empty page. Buckets that overlap the live samples are dropped, as are ones already known.
    */
   public seed(cycles: readonly MetricsCycle[], resolutionMs: number): void {
      let earliestLive = Infinity;
      for (const t of this.cycles.keys()) earliestLive = Math.min(earliestLive, t);

      let added = false;
      for (const cycle of cycles) {
         if (cycle.t + resolutionMs > earliestLive || this.cycles.has(cycle.t)) continue;
         this.cycles.set(cycle.t, cycle);
         added = true;
      }
      if (added) this.scheduleFlush();
   }

   public reset(): void {
      this.states.clear();
      this.cycles.clear();
      this.cancelFlush();
      this.publish();
   }

   public destroy(): void {
      this.cancelFlush();
   }

   private addToCycle(ts: number, serviceName: string, usage: ServiceUsage): void {
      let cycle = this.cycles.get(ts);
      if (!cycle) {
         cycle = { t: ts, services: new Map() };
         this.cycles.set(ts, cycle);
      }
      let service = cycle.services.get(serviceName);
      if (!service) {
         service = emptyUsage();
         cycle.services.set(serviceName, service);
      }
      addUsage(service, usage);
   }

   private scheduleFlush(): void {
      if (this.flushTimer !== null) return;
      this.flushTimer = setTimeout(() => {
         this.flushTimer = null;
         this.publish();
      }, FLUSH_DELAY_MS);
   }

   private cancelFlush(): void {
      if (this.flushTimer !== null) {
         clearTimeout(this.flushTimer);
         this.flushTimer = null;
      }
   }

   private publish(): void {
      const cycles = [...this.cycles.values()].sort((a, b) => a.t - b.t);
      const newest = cycles.at(-1)?.t ?? 0;
      const kept = cycles.filter((c) => newest - c.t <= CYCLE_RETENTION_MS);
      if (kept.length !== cycles.length) {
         for (const c of cycles) {
            if (newest - c.t > CYCLE_RETENTION_MS) this.cycles.delete(c.t);
         }
      }

      this._snapshot.set({
         version: ++this.version,
         containers: [...this.states.values()],
         cycles: kept,
         intervalMs: detectInterval(kept),
      });
   }
}

/** Median gap between the last few cycles; robust against a missed or delayed cycle. */
function detectInterval(cycles: readonly MetricsCycle[]): number {
   const recent = cycles.slice(-12);
   const gaps: number[] = [];
   for (let i = 1; i < recent.length; i++) {
      const gap = recent[i].t - recent[i - 1].t;
      if (gap >= 1000) gaps.push(gap);
   }
   if (gaps.length === 0) return DEFAULT_INTERVAL_MS;
   gaps.sort((a, b) => a - b);
   return gaps[Math.floor(gaps.length / 2)];
}
