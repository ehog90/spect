import type {
   ContainerHistoryPoint,
   ContainerHistoryRangeOption,
   ContainerHistoryResponse,
   ContainerMetricKind,
   ContainerRates,
   ContainerSeverity,
   ContainerServicePreset,
   MetricsCycle,
   ServiceUsage,
   SparklinePath,
} from '@app/types/container-metrics.type';
import {
   siAngular,
   siApachekafka,
   siClaude,
   siDocker,
   siDotnet,
   siGo,
   siModelcontextprotocol,
   siMongodb,
   siRedis,
   siSocketdotio,
} from 'simple-icons';

/**
 * Known Compose services. The first eight get their own chart colour (`colorSlot`), in this order; every other
 * service keeps its icon but is folded into "Egyéb" in the charts, so the categorical palette never cycles.
 */
export const CONTAINER_SERVICE_PRESETS: ReadonlyMap<string, ContainerServicePreset> = new Map([
   ['spect-api', { label: 'API', icon: 'plug', brand: siDotnet, colorSlot: 0 }],
   ['spect-ui', { label: 'Felület', icon: 'display', brand: siAngular, colorSlot: 1 }],
   ['spect-comment-broker', { label: 'Komment-közvetítő', icon: 'tower-broadcast', colorSlot: 2 }],
   ['spect-comment-processor', { label: 'Komment-feldolgozó', icon: 'gears', colorSlot: 3 }],
   ['spect-comment-reactor', { label: 'Komment-reaktor', icon: 'atom', colorSlot: 4 }],
   ['spect-mongo', { label: 'MongoDB', icon: 'leaf', brand: siMongodb, colorSlot: 5 }],
   ['spect-user-worker', { label: 'Felhasználó-feldolgozó', icon: 'user-gear', colorSlot: 6 }],
   ['spect-redis', { label: 'Redis', icon: 'cubes-stacked', brand: siRedis, colorSlot: 7 }],
   ['spect-comment-stream', { label: 'Socket.IO szerver', icon: 'wave-square', brand: siSocketdotio }],
   ['spect-media-converter', { label: 'Médiakonvertáló', icon: 'photo-film', brand: siGo }],
   ['spect-redpanda', { label: 'Redpanda', icon: 'paw', brand: siApachekafka }],
   ['spect-redpanda-console', { label: 'Redpanda konzol', icon: 'terminal' }],
   ['spect-docker-proxy', { label: 'Docker proxy', icon: 'shield-halved', brand: siDocker }],
   ['spect-mcp', { label: 'MCP-szerver', icon: 'robot', brand: siModelcontextprotocol }],
   ['spect-chat', { label: 'AI chatbot', icon: 'comment-dots', brand: siClaude }],
   ['spect-ai-pipeline', { label: 'AI pipeline', icon: 'diagram-project', brand: siClaude }],
   ['spect-container-monitor', { label: 'Konténer-figyelő', icon: 'gauge' }],
] satisfies [string, ContainerServicePreset][]);

const FALLBACK_ICON = 'cube';

/**
 * Categorical palette, one step per theme. The order is part of the colour-blind safety (adjacent slots stay apart
 * for protan/deutan/tritan viewers), so do not reorder; validated against #ffffff (light) and #222222 (dark).
 */
const PALETTE_LIGHT = [
   '#257de0',
   '#f47230',
   '#00b894',
   '#f2a600',
   '#ee7fac',
   '#008a17',
   '#6a4ce2',
   '#ec4647',
];
const PALETTE_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const OTHER_LIGHT = '#8a8a8a';
const OTHER_DARK = '#8f8f8f';

/**
 * Services without a palette slot are told apart by the lightness of one grey and, on lines, by the dash pattern,
 * never by extra hues: a ninth categorical colour cannot be kept apart from the others.
 */
export const OTHER_DASHES = [
   'Solid',
   'ShortDash',
   'Dot',
   'LongDash',
   'DashDot',
   'ShortDot',
   'LongDashDot',
] as const;

export function otherShade(index: number, count: number, dark: boolean): string {
   const [from, to] = dark ? [0.5, 0.82] : [0.36, 0.68];
   const lightness = count <= 1 ? (from + to) / 2 : from + ((to - from) * index) / (count - 1);
   const channel = Math.round(lightness * 255)
      .toString(16)
      .padStart(2, '0');
   return `#${channel}${channel}${channel}`;
}

export const OTHER_ENTITY_ID = '__other__';
export const OTHER_ENTITY_LABEL = 'Egyéb';

export function servicePreset(name: string): ContainerServicePreset {
   return CONTAINER_SERVICE_PRESETS.get(name) ?? { label: prettifyServiceName(name), icon: FALLBACK_ICON };
}

/** `spect-foo-bar` → `Foo bar`. */
function prettifyServiceName(name: string): string {
   const bare = name
      .replace(/^spect-/, '')
      .replace(/[-_]+/g, ' ')
      .trim();
   return bare ? bare[0].toUpperCase() + bare.slice(1) : name;
}

export function slotColor(slot: number | undefined, dark: boolean): string {
   if (slot === undefined) return dark ? OTHER_DARK : OTHER_LIGHT;
   return (dark ? PALETTE_DARK : PALETTE_LIGHT)[slot];
}

// #region Formatting

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];
const oneDecimal = new Intl.NumberFormat('hu-HU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const noDecimal = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

export function formatBytes(bytes: number): string {
   if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
   const i = Math.min(BYTE_UNITS.length - 1, Math.floor(Math.log2(bytes) / 10));
   const value = bytes / 1024 ** i;
   return `${(value < 10 && i > 0 ? oneDecimal : noDecimal).format(value)} ${BYTE_UNITS[i]}`;
}

export function formatRate(bytesPerSec: number): string {
   return `${formatBytes(bytesPerSec)}/s`;
}

export function formatPercent(value: number): string {
   return `${(value < 100 ? oneDecimal : noDecimal).format(value)}%`;
}

export function formatAge(ms: number): string {
   const s = Math.max(0, Math.floor(ms / 1000));
   if (s < 5) return 'most';
   if (s < 60) return `${s} mp`;
   if (s < 3600) return `${Math.floor(s / 60)} p`;
   return `${Math.floor(s / 3600)} ó`;
}

export function formatInterval(ms: number): string {
   const s = Math.round(ms / 1000);
   return s < 60 ? `${s} mp` : `${oneDecimal.format(s / 60)} p`;
}

// #endregion Formatting

// #region Metrics

export const METRIC_LABELS: Record<ContainerMetricKind, string> = {
   cpu: 'CPU',
   memory: 'Memória',
   network: 'Hálózat',
   disk: 'Lemez I/O',
};

/** The value a metric charts for one service; null when a rate is not known yet. */
export function metricValue(kind: ContainerMetricKind, usage: ServiceUsage): number | null {
   switch (kind) {
      case 'cpu':
         return usage.cpu;
      case 'memory':
         return usage.memory;
      case 'network':
         return usage.ratesKnown ? usage.netRx + usage.netTx : null;
      case 'disk':
         return usage.ratesKnown ? usage.diskRead + usage.diskWrite : null;
   }
}

export function formatMetric(kind: ContainerMetricKind, value: number): string {
   switch (kind) {
      case 'cpu':
         return formatPercent(value);
      case 'memory':
         return formatBytes(value);
      default:
         return formatRate(value);
   }
}

/** The two halves of a rate metric (in/out, read/write), for the legend detail line. */
export function metricDetail(kind: ContainerMetricKind, usage: ServiceUsage): string | null {
   if (!usage.ratesKnown) return kind === 'network' || kind === 'disk' ? 'mérés folyamatban' : null;
   switch (kind) {
      case 'network':
         return `↓ ${formatRate(usage.netRx)} · ↑ ${formatRate(usage.netTx)}`;
      case 'disk':
         return `R ${formatRate(usage.diskRead)} · W ${formatRate(usage.diskWrite)}`;
      default:
         return usage.replicas > 1 ? `${usage.replicas} replika` : null;
   }
}

export function emptyUsage(): ServiceUsage {
   return {
      replicas: 0,
      cpu: 0,
      memory: 0,
      netRx: 0,
      netTx: 0,
      diskRead: 0,
      diskWrite: 0,
      ratesKnown: false,
   };
}

export function addUsage(target: ServiceUsage, source: ServiceUsage): void {
   target.replicas += source.replicas;
   target.cpu += source.cpu;
   target.memory += source.memory;
   target.netRx += source.netRx;
   target.netTx += source.netTx;
   target.diskRead += source.diskRead;
   target.diskWrite += source.diskWrite;
   target.ratesKnown ||= source.ratesKnown;
}

/** 100% CPU is one full core (`docker stats` semantics). */
export function cpuSeverity(percent: number): ContainerSeverity {
   if (percent >= 80) return 'crit';
   if (percent >= 50) return 'warn';
   return 'ok';
}

export function memorySeverity(percent: number): ContainerSeverity {
   if (percent >= 85) return 'crit';
   if (percent >= 65) return 'warn';
   return 'ok';
}

export function worstSeverity(...levels: ContainerSeverity[]): ContainerSeverity {
   if (levels.includes('crit')) return 'crit';
   if (levels.includes('warn')) return 'warn';
   return 'ok';
}

// #endregion Metrics

// #region Rates and history

/** The cumulative counters of a sample, whether it is a live message or a history bucket. */
export type ContainerCounters = {
   networkRxBytes: number;
   networkTxBytes: number;
   blockReadBytes: number;
   blockWriteBytes: number;
};

/** Byte rates between two samples of the same container; null when they cannot be compared. */
export function computeRates(
   prev: ContainerCounters,
   next: ContainerCounters,
   dtSec: number,
): ContainerRates | null {
   if (dtSec <= 0) return null;
   const rate = (a: number, b: number) => Math.max(0, (b - a) / dtSec);
   // A counter that went backwards means the container restarted; the difference is meaningless.
   if (
      next.networkRxBytes < prev.networkRxBytes ||
      next.networkTxBytes < prev.networkTxBytes ||
      next.blockReadBytes < prev.blockReadBytes ||
      next.blockWriteBytes < prev.blockWriteBytes
   ) {
      return null;
   }
   return {
      netRx: rate(prev.networkRxBytes, next.networkRxBytes),
      netTx: rate(prev.networkTxBytes, next.networkTxBytes),
      diskRead: rate(prev.blockReadBytes, next.blockReadBytes),
      diskWrite: rate(prev.blockWriteBytes, next.blockWriteBytes),
   };
}

/** Usage of one replica at one point in time. */
export function replicaUsageOf(cpu: number, memory: number, rates: ContainerRates | null): ServiceUsage {
   return {
      replicas: 1,
      cpu,
      memory,
      netRx: rates?.netRx ?? 0,
      netTx: rates?.netTx ?? 0,
      diskRead: rates?.diskRead ?? 0,
      diskWrite: rates?.diskWrite ?? 0,
      ratesKnown: rates !== null,
   };
}

/** `live` is the last hour, seeded from the history and then kept current from the socket. */
export const HISTORY_RANGES: readonly ContainerHistoryRangeOption[] = [
   { id: 'live', label: 'Élő', title: 'az elmúlt órában', hours: 1 },
   { id: '6h', label: '6 ó', title: 'az elmúlt 6 órában', hours: 6 },
   { id: '24h', label: '24 ó', title: 'az elmúlt 24 órában', hours: 24 },
   { id: '3d', label: '3 nap', title: 'az elmúlt 3 napban', hours: 72 },
   { id: '7d', label: '7 nap', title: 'az elmúlt 7 napban', hours: 168 },
];

/**
 * Turns a history response into collection cycles, the shape the live data has: per time, the usage of every
 * service summed over its replicas. Rates come from consecutive buckets of the same replica, so the first bucket of
 * a replica (and the first after a restart) has none.
 */
export function historyToCycles(history: ContainerHistoryResponse): MetricsCycle[] {
   const byTime = new Map<number, MetricsCycle>();

   for (const service of history.services) {
      for (const replica of service.replicas) {
         let prev: { t: number; point: ContainerHistoryPoint } | null = null;
         for (const point of replica.points) {
            const t = Date.parse(point.time);
            if (!Number.isFinite(t)) continue;

            const rates = prev ? computeRates(prev.point, point, (t - prev.t) / 1000) : null;
            let cycle = byTime.get(t);
            if (!cycle) {
               cycle = { t, services: new Map() };
               byTime.set(t, cycle);
            }
            let usage = cycle.services.get(service.serviceName);
            if (!usage) {
               usage = emptyUsage();
               cycle.services.set(service.serviceName, usage);
            }
            addUsage(usage, replicaUsageOf(point.cpuUsagePercent, point.memoryUsageBytes, rates));
            prev = { t, point };
         }
      }
   }

   return [...byTime.values()].sort((a, b) => a.t - b.t);
}

// #endregion Rates and history

// #region Chart time

const HOUR_MS = 3_600_000;
/** From this span on, times on the chart carry a date. */
export const CHART_DATE_SPAN_MS = 36 * HOUR_MS;

const clockFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });
const clockSecondsFormat = new Intl.DateTimeFormat('hu-HU', {
   hour: '2-digit',
   minute: '2-digit',
   second: '2-digit',
});
const dayFormat = new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric' });
const dayClockFormat = new Intl.DateTimeFormat('hu-HU', {
   month: 'short',
   day: 'numeric',
   hour: '2-digit',
   minute: '2-digit',
});

/** A time in a tooltip or stat: seconds for short spans, a date for long ones. */
export function formatChartTime(time: number, spanMs: number): string {
   if (spanMs >= CHART_DATE_SPAN_MS) return dayClockFormat.format(time);
   return (spanMs <= 2 * HOUR_MS ? clockSecondsFormat : clockFormat).format(time);
}

/** An x-axis label: the date at local midnight on long spans, the time otherwise. */
export function formatChartTick(time: number, spanMs: number): string {
   if (spanMs >= CHART_DATE_SPAN_MS) {
      const d = new Date(time);
      if (d.getHours() === 0 && d.getMinutes() === 0) return dayFormat.format(time);
   }
   return clockFormat.format(time);
}

// #endregion Chart time

/**
 * Line and area path data for a sparkline in a `0 0 100 32` viewBox. Null points break the line; fewer than two
 * known values give null. `min`/`max` default to the data range (with `floorZero` pinning the bottom to 0).
 */
export function sparklinePath(values: readonly (number | null)[], floorZero = true): SparklinePath | null {
   const known = values.filter((v): v is number => v !== null && Number.isFinite(v));
   if (known.length < 2) return null;

   const max = Math.max(...known);
   const min = floorZero ? 0 : Math.min(...known);
   const span = max - min || 1;
   const step = 100 / (values.length - 1);
   const top = 3;
   const height = 32 - top - 1;

   let line = '';
   let area = '';
   let segment: string[] = [];
   const closeSegment = () => {
      if (segment.length > 1) {
         line += `M${segment.join('L')}`;
         const first = segment[0].split(',')[0];
         const last = segment[segment.length - 1].split(',')[0];
         area += `M${first},32L${segment.join('L')}L${last},32Z`;
      }
      segment = [];
   };

   values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
         closeSegment();
         return;
      }
      const x = (i * step).toFixed(2);
      const y = (top + height - ((v - min) / span) * height).toFixed(2);
      segment.push(`${x},${y}`);
   });
   closeSegment();

   return line ? { line, area } : null;
}
