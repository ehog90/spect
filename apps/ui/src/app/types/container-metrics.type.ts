import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type { ContainerMetricsMessage } from '@app/types/live.type';

/** Metric the resource charts show. */
export type ContainerMetricKind = 'cpu' | 'memory' | 'network' | 'disk';

/** Sort order of the service list. */
export type ContainerServiceSort = 'default' | 'cpu' | 'memory';

export type ContainerSeverity = 'ok' | 'warn' | 'crit';

/** Display metadata for a known Compose service. */
export type ContainerServicePreset = {
   label: string;
   icon: IconName;
   /** Index into the categorical chart palette; services without one are folded into "Egyéb" in the charts. */
   colorSlot?: number;
};

/** Byte rates (bytes / second) derived from two consecutive cumulative samples of one container. */
export type ContainerRates = {
   netRx: number;
   netTx: number;
   diskRead: number;
   diskWrite: number;
};

/** One sample of one container, kept for the sparklines. */
export type ContainerSample = {
   t: number;
   cpu: number;
   memory: number;
};

/** Latest known state of one `serviceName/replicaIndex`. */
export type ContainerState = {
   key: string;
   message: ContainerMetricsMessage;
   /** `collectedAt` in epoch ms. */
   ts: number;
   rates: ContainerRates | null;
   /** Recent samples of the current container ID, oldest first. */
   history: readonly ContainerSample[];
};

/** Resource usage summed over the replicas of one service. */
export type ServiceUsage = {
   replicas: number;
   cpu: number;
   memory: number;
   netRx: number;
   netTx: number;
   diskRead: number;
   diskWrite: number;
   /** True once at least one replica had two samples, so the rates are real and not just missing. */
   ratesKnown: boolean;
};

/** One collection cycle of the monitor: every container is sampled with the same `collectedAt`. */
export type MetricsCycle = {
   t: number;
   services: Map<string, ServiceUsage>;
};

export type ContainerMetricsSnapshot = {
   version: number;
   containers: readonly ContainerState[];
   /** Cycles seen while the page was open, oldest first. */
   cycles: readonly MetricsCycle[];
   /** Detected collection interval in ms. */
   intervalMs: number;
};

/** SVG path data for a sparkline drawn in `viewBox="0 0 100 32"`. */
export type SparklinePath = {
   line: string;
   area: string;
};

/** Cumulative traffic since container start. */
export type ContainerTotals = {
   netRx: number;
   netTx: number;
   diskRead: number;
   diskWrite: number;
};

export type ReplicaView = {
   key: string;
   replicaIndex: number;
   containerId: string;
   containerName: string;
   collectedAt: number;
   cpu: number;
   peakCpu: number;
   memory: number;
   memoryLimit: number;
   memoryPercent: number;
   rates: ContainerRates | null;
   totals: ContainerTotals;
   cpuTrend: SparklinePath | null;
   severity: ContainerSeverity;
};

export type ServiceView = {
   name: string;
   label: string;
   icon: IconName;
   color: string;
   /** Has its own colour in the charts (otherwise it is part of "Egyéb"). */
   charted: boolean;
   /** Replicas reporting in the current cycles. */
   replicas: ReplicaView[];
   /** Replicas that stopped reporting (stopped, removed or scaled down). */
   inactiveReplicas: ReplicaView[];
   usage: ServiceUsage;
   totals: ContainerTotals;
   severity: ContainerSeverity;
   severityLabel: string;
   /** Lower-cased text the quick filter matches against. */
   searchText: string;
};

export type ContainerKpi = {
   id: string;
   label: string;
   icon: IconName;
   value: string;
   detail: string;
   trend: SparklinePath | null;
   severity: ContainerSeverity;
};

/** One coloured series of the charts: a charted service, or "Egyéb" for the rest. */
export type ContainerChartEntity = {
   id: string;
   label: string;
   icon: IconName;
   color: string;
   /** Service names folded into this entity. */
   members: readonly string[];
};

export type ContainerLegendRow = {
   id: string;
   label: string;
   icon: IconName;
   color: string;
   value: string;
   detail: string | null;
   /** Share of the visible total, 0-100; null when hidden or the total is 0. */
   share: number | null;
   hidden: boolean;
   title: string;
};

// #region History

/** Time window of the trend chart. `live` is the last hour, kept up to date from the socket. */
export type ContainerHistoryRange = 'live' | '6h' | '24h' | '3d' | '7d';

export type ContainerHistoryRangeOption = {
   id: ContainerHistoryRange;
   label: string;
   /** Heading fragment, e.g. "az elmúlt 6 órában". */
   title: string;
   hours: number;
};

/** One bucket of `GET /api/container-metrics/history`. CPU and memory are averages, the counters cumulative. */
export type ContainerHistoryPoint = {
   /** Bucket start, UTC ISO-8601. */
   time: string;
   cpuUsagePercent: number;
   memoryUsageBytes: number;
   memoryLimitBytes: number;
   memoryUsagePercent: number;
   networkRxBytes: number;
   networkTxBytes: number;
   blockReadBytes: number;
   blockWriteBytes: number;
};

export type ContainerHistoryReplica = {
   replicaIndex: number;
   containerName: string;
   /** Oldest first; buckets without samples are missing. */
   points: ContainerHistoryPoint[];
};

export type ContainerHistoryService = {
   serviceName: string;
   replicas: ContainerHistoryReplica[];
};

export type ContainerHistoryResponse = {
   from: string;
   to: string;
   resolutionSeconds: number;
   services: ContainerHistoryService[];
};

/** A history response turned into chart cycles. */
export type LoadedContainerHistory = {
   range: ContainerHistoryRange;
   cycles: readonly MetricsCycle[];
   resolutionMs: number;
   /** Requested window in epoch ms; the chart shows all of it, even where nothing was stored. */
   fromMs: number;
   toMs: number;
   loadedAt: number;
};

// #endregion History
