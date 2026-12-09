import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   computed,
   effect,
   inject,
   input,
   signal,
   untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type {
   ContainerChartEntity,
   ContainerHistoryRange,
   ContainerLegendRow,
   ContainerMetricKind,
   LoadedContainerHistory,
   MetricsCycle,
   ServiceUsage,
} from '@app/types/container-metrics.type';
import type { AngularChartOptions } from '@app/types/chart.type';
import {
   CHART_FONT_FAMILY,
   HU_CHART_LANG,
   chartZooming,
   renderTooltipCard,
} from '@helpers/area-chart.helper';
import {
   HISTORY_RANGES,
   METRIC_LABELS,
   OTHER_ENTITY_ID,
   OTHER_ENTITY_LABEL,
   addUsage,
   emptyUsage,
   formatChartTick,
   formatChartTime,
   formatMetric,
   metricDetail,
   metricValue,
   historyToCycles,
   otherShade,
} from '@helpers/container-metrics.helper';
import { ContainerServiceIconComponent } from './container-service-icon.component';
import { ContainerMetricsDataService } from '@services/data/container-metrics-data.service';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';
import { Subscription, fromEvent } from 'rxjs';
import { UiSegmentedComponent, UiSegmentedOption } from '../ui/segmented/ui-segmented.component';

const HOUR_MS = 3_600_000;
/** A history range that was loaded this recently is shown as is, without asking the server again. */
const HISTORY_FRESH_MS = 30_000;
/** While a history range is open, it is reloaded this often (the server caches responses for 15 s). */
const HISTORY_REFRESH_MS = 60_000;
/** A gap this many times the sample spacing breaks the lines instead of being bridged. */
const GAP_FACTOR = 2.5;
const NO_CYCLES: readonly MetricsCycle[] = [];

type TrendState = 'loading' | 'error' | 'empty' | 'ready';

type ChartColors = {
   text: string;
   surface: string;
   tooltip: string;
   grid: string;
};

/**
 * Split (donut) and trend (lines over the last hour up to a week) of one metric across the services, with one HTML
 * legend for both. The legend rows are buttons: clicking hides a service in both charts, hovering highlights it.
 * Ranges beyond the live hour are loaded from the history endpoint when they are picked.
 */
@Component({
   selector: 'regor-container-resource-panel',
   templateUrl: './container-resource-panel.component.html',
   styleUrls: ['./container-resource-panel.component.scss'],
   imports: [DecimalPipe, FaIconComponent, ChartModule, UiSegmentedComponent, ContainerServiceIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContainerResourcePanelComponent {
   public readonly entities = input.required<readonly ContainerChartEntity[]>();
   /** Usage of the reporting replicas, per service name. */
   public readonly current = input.required<ReadonlyMap<string, ServiceUsage>>();
   /** The live cycles (the last hour, seeded from the history). */
   public readonly cycles = input.required<readonly MetricsCycle[]>();
   /** Spacing of the live cycles. */
   public readonly intervalMs = input(30_000);
   public readonly dark = input.required<boolean>();

   private readonly data = inject(ContainerMetricsDataService);
   private readonly destroyRef = inject(DestroyRef);

   public readonly metric = signal<ContainerMetricKind>('cpu');
   public readonly hidden = signal<ReadonlySet<string>>(new Set());
   /** Whether the services inside "Egyéb" are listed in the legend. */
   public readonly otherExpanded = signal(true);

   public readonly metricOptions: UiSegmentedOption[] = [
      { id: 'cpu', label: 'CPU', icon: ['fas', 'microchip'] },
      { id: 'memory', label: 'Memória', icon: ['fas', 'memory'] },
      { id: 'network', label: 'Hálózat', icon: ['fas', 'network-wired'] },
      { id: 'disk', label: 'Lemez', icon: ['fas', 'hard-drive'] },
   ];

   public readonly rangeOptions: UiSegmentedOption[] = HISTORY_RANGES.map(({ id, label }) => ({ id, label }));
   public readonly range = signal<ContainerHistoryRange>('live');
   public readonly loading = signal(false);
   public readonly failed = signal(false);

   public readonly splitChart: Chart;
   public readonly trendChart: Chart;

   private readonly loaded = signal<ReadonlyMap<ContainerHistoryRange, LoadedContainerHistory>>(new Map());
   private request: Subscription | null = null;

   private readonly rangeOption = computed(
      () => HISTORY_RANGES.find((r) => r.id === this.range()) ?? HISTORY_RANGES[0],
   );
   private readonly activeHistory = computed(() => this.loaded().get(this.range()) ?? null);

   /** What the trend chart plots: the live hour, or the loaded history of the picked range. */
   public readonly trendCycles = computed<readonly MetricsCycle[]>(() =>
      this.range() === 'live' ? this.cycles() : (this.activeHistory()?.cycles ?? NO_CYCLES),
   );
   private readonly stepMs = computed(() =>
      this.range() === 'live' ? this.intervalMs() : (this.activeHistory()?.resolutionMs ?? this.intervalMs()),
   );
   /** Length of the picked range; decides whether times on the chart carry a date. */
   private readonly spanMs = computed(() => this.rangeOption().hours * HOUR_MS);

   public readonly rangeTitle = computed(() => this.rangeOption().title);
   public readonly resolutionNote = computed(() =>
      this.range() === 'live'
         ? `${resolutionLabel(this.stepMs())} mintavétel`
         : `${resolutionLabel(this.stepMs())} átlagok`,
   );

   public readonly trendState = computed<TrendState>(() => {
      if (this.range() !== 'live' && !this.activeHistory()) return this.failed() ? 'error' : 'loading';
      return this.trendCycles().length >= 2 ? 'ready' : 'empty';
   });
   /** A reload is running behind data that is already shown. */
   public readonly refreshing = computed(() => this.loading() && this.activeHistory() !== null);

   /** Average, peak and latest of the visible services' total over the plotted range. */
   public readonly stats = computed(() => {
      const kind = this.metric();
      const hidden = this.hidden();
      const visible = this.entities().filter((e) => !hidden.has(e.id));
      const span = this.spanMs();
      let sum = 0;
      let count = 0;
      let peak = -1;
      let peakAt = 0;
      let last = 0;
      for (const cycle of this.trendCycles()) {
         let total = 0;
         let known = false;
         for (const entity of visible) {
            const v = cycleValue(kind, entity.members, cycle);
            if (v === null) continue;
            total += v;
            known = true;
         }
         if (!known) continue;
         sum += total;
         count++;
         last = total;
         if (total > peak) {
            peak = total;
            peakAt = cycle.t;
         }
      }
      if (count === 0) return { avg: '—', peak: '—', peakAt: null, last: '—' };
      return {
         avg: formatMetric(kind, sum / count),
         peak: formatMetric(kind, peak),
         peakAt: formatChartTime(peakAt, span),
         last: formatMetric(kind, last),
      };
   });

   /** Current usage per chart entity ("Egyéb" sums its members). */
   private readonly entityUsage = computed(() => {
      const current = this.current();
      return new Map(this.entities().map((e) => [e.id, sumMembers(e.members, current)] as const));
   });

   public readonly legend = computed<ContainerLegendRow[]>(() => {
      const kind = this.metric();
      const hidden = this.hidden();
      const usage = this.entityUsage();
      const expanded = this.otherExpanded();
      const items = this.entities().map((entity) => {
         const u = usage.get(entity.id) ?? emptyUsage();
         return { entity, u, value: metricValue(kind, u) };
      });
      const total = items.reduce((sum, r) => (hidden.has(r.entity.id) ? sum : sum + (r.value ?? 0)), 0);

      const rowOf = ({ entity, u, value }: (typeof items)[number], level: 0 | 1): ContainerLegendRow => {
         const isHidden = hidden.has(entity.id);
         return {
            id: entity.id,
            label: entity.label,
            icon: entity.icon,
            brand: entity.brand,
            color: entity.color,
            value: u.replicas === 0 ? '—' : value === null ? '…' : formatMetric(kind, value),
            detail: u.replicas === 0 ? 'nem jelent' : metricDetail(kind, u),
            share: !isHidden && total > 0 && value !== null ? (value / total) * 100 : null,
            hidden: isHidden,
            title: `${entity.label}: ${isHidden ? 'megjelenítés' : 'elrejtés'}`,
            level,
            expandable: false,
            expanded: false,
         };
      };

      const rows = items.filter((r) => r.entity.group === null).map((r) => rowOf(r, 0));
      const children = items.filter((r) => r.entity.group !== null);
      if (children.length === 0) return rows;

      // "Egyéb": one row for the sum, then (when open) every service in it.
      const childRows = children.map((r) => rowOf(r, 1));
      const known = children.filter((r) => r.value !== null);
      const sum = known.reduce((acc, r) => acc + (r.value ?? 0), 0);
      const allHidden = children.every((r) => hidden.has(r.entity.id));
      const shares = childRows.filter((r) => r.share !== null);
      rows.push({
         id: OTHER_ENTITY_ID,
         label: OTHER_ENTITY_LABEL,
         icon: 'ellipsis',
         brand: null,
         color: otherShade(0, 1, this.dark()),
         value: known.length > 0 ? formatMetric(kind, sum) : '…',
         detail: `${children.length} szolgáltatás`,
         share: shares.length > 0 ? shares.reduce((acc, r) => acc + (r.share ?? 0), 0) : null,
         hidden: allHidden,
         title: `${OTHER_ENTITY_LABEL}: ${allHidden ? 'megjelenítés' : 'elrejtés'}`,
         level: 0,
         expandable: true,
         expanded,
      });
      if (expanded) rows.push(...childRows);
      return rows;
   });

   public readonly total = computed(() => {
      const kind = this.metric();
      const hidden = this.hidden();
      let sum = 0;
      let known = false;
      for (const [id, u] of this.entityUsage()) {
         if (hidden.has(id)) continue;
         const v = metricValue(kind, u);
         if (v !== null) {
            sum += v;
            known = true;
         }
      }
      return known ? formatMetric(kind, sum) : '—';
   });

   public readonly metricLabel = computed(() => METRIC_LABELS[this.metric()]);
   public readonly anyHidden = computed(() => this.hidden().size > 0);

   private renderQueued = false;
   private renderedKind: ContainerMetricKind | null = null;
   private renderedRange: ContainerHistoryRange | null = null;
   private appliedWindow = '';
   private colors: ChartColors = readColors();

   constructor() {
      this.splitChart = new Chart(this.splitOptions());
      this.trendChart = new Chart(this.trendOptions());

      // Draw as soon as a chart exists; afterwards the effect below keeps it in sync.
      this.splitChart.ref$.pipe(takeUntilDestroyed()).subscribe(() => this.scheduleRender());
      this.trendChart.ref$.pipe(takeUntilDestroyed()).subscribe(() => this.scheduleRender());

      effect(() => {
         this.entities();
         this.entityUsage();
         this.trendCycles();
         this.stepMs();
         this.spanMs();
         this.metric();
         this.hidden();
         untracked(() => this.scheduleRender());
      });

      effect(() => {
         this.dark();
         untracked(() => {
            this.colors = readColors();
            this.applyTheme();
            this.scheduleRender();
         });
      });

      // A background tab skips the redraws and reloads; catch up when it is visible again.
      fromEvent(document, 'visibilitychange')
         .pipe(takeUntilDestroyed())
         .subscribe(() => {
            if (document.visibilityState !== 'visible') return;
            this.load(this.range(), false);
            this.scheduleRender();
         });

      const refresh = setInterval(() => {
         if (document.visibilityState === 'visible') this.load(this.range(), true);
      }, HISTORY_REFRESH_MS);
      this.destroyRef.onDestroy(() => {
         clearInterval(refresh);
         this.request?.unsubscribe();
      });
   }

   // #region Range

   public setRange(id: string): void {
      const range = id as ContainerHistoryRange;
      if (range === this.range()) return;
      this.range.set(range);
      this.load(range, false);
   }

   public retry(): void {
      this.load(this.range(), true);
   }

   /** Loads a history range unless it is `live` or was loaded a moment ago (`force` skips that check). */
   private load(range: ContainerHistoryRange, force: boolean): void {
      this.request?.unsubscribe();
      this.request = null;
      this.failed.set(false);

      const option = HISTORY_RANGES.find((r) => r.id === range);
      const cached = this.loaded().get(range);
      if (
         range === 'live' ||
         !option ||
         (cached && !force && Date.now() - cached.loadedAt < HISTORY_FRESH_MS)
      ) {
         this.loading.set(false);
         return;
      }

      this.loading.set(true);
      this.request = this.data.getHistory(option.hours).subscribe({
         next: (history) => {
            const to = Date.parse(history.to);
            const entry: LoadedContainerHistory = {
               range,
               cycles: historyToCycles(history),
               resolutionMs: history.resolutionSeconds * 1000,
               fromMs: Date.parse(history.from),
               toMs: to,
               loadedAt: Date.now(),
            };
            this.loaded.update((map) => new Map(map).set(range, entry));
            this.loading.set(false);
         },
         error: () => {
            this.failed.set(true);
            this.loading.set(false);
         },
      });
   }

   // #endregion Range

   // #region Legend

   public setMetric(id: string): void {
      this.metric.set(id as ContainerMetricKind);
   }

   /** The entity ids a legend id stands for: itself, or the services of a group. */
   private idsOf(id: string): string[] {
      const members = this.entities().filter((e) => e.group === id);
      return members.length > 0 ? members.map((e) => e.id) : [id];
   }

   public toggleExpanded(): void {
      this.otherExpanded.update((open) => !open);
   }

   public toggle(id: string): void {
      const ids = this.idsOf(id);
      this.hidden.update((set) => {
         const next = new Set(set);
         if (ids.every((i) => next.has(i))) ids.forEach((i) => next.delete(i));
         else ids.forEach((i) => next.add(i));
         // Hiding the last visible entity would leave both charts empty; show everything again instead.
         return next.size >= this.entities().length ? new Set() : next;
      });
   }

   public showAll(): void {
      this.hidden.set(new Set());
   }

   /** Only this entity stays visible; again on the same one shows everything. */
   public solo(id: string): void {
      const keep = new Set(this.idsOf(id));
      const others = this.entities()
         .map((e) => e.id)
         .filter((e) => !keep.has(e));
      const alreadySolo =
         others.every((e) => this.hidden().has(e)) && [...keep].every((e) => !this.hidden().has(e));
      this.hidden.set(alreadySolo ? new Set() : new Set(others));
   }

   public highlight(id: string | null): void {
      const ids = id === null ? null : new Set(this.idsOf(id));
      const trend = this.trendChart.ref;
      if (trend) {
         for (const series of trend.series) {
            series.setState(
               ids === null ? '' : ids.has(String(series.options.id)) ? 'hover' : 'inactive',
               true,
            );
         }
      }
      const split = this.splitChart.ref;
      if (split?.series[0]) {
         for (const point of split.series[0].points) {
            point.setState(ids?.has(String(point.options.id)) ? 'hover' : '');
         }
      }
   }

   // #endregion Legend

   // #region Rendering

   private scheduleRender(): void {
      if (this.renderQueued) return;
      this.renderQueued = true;
      requestAnimationFrame(() => {
         this.renderQueued = false;
         if (document.visibilityState !== 'visible') return;
         this.renderSplit();
         this.renderTrend();
      });
   }

   private renderSplit(): void {
      const chart = this.splitChart.ref;
      if (!chart?.series[0]) return;
      const kind = this.metric();
      const hidden = this.hidden();
      const usage = this.entityUsage();
      const data: Highcharts.PointOptionsObject[] = [];
      for (const entity of this.entities()) {
         if (hidden.has(entity.id)) continue;
         const value = metricValue(kind, usage.get(entity.id) ?? emptyUsage());
         if (value === null || value <= 0) continue;
         data.push({ id: entity.id, name: entity.label, y: value, color: entity.color });
      }
      chart.series[0].setData(data, true, false, false);
   }

   private renderTrend(): void {
      const chart = this.trendChart.ref;
      if (!chart) return;
      const kind = this.metric();
      const hidden = this.hidden();
      const range = this.range();
      const entities = this.entities();
      const timeline = buildTimeline(this.trendCycles(), this.stepMs() * GAP_FACTOR, this.stepMs());
      const wanted = new Set(entities.map((e) => e.id));

      // A new range starts unzoomed, over its whole window.
      if (this.renderedRange !== range) {
         if (this.renderedRange !== null) chart.zoomOut();
         this.renderedRange = range;
      }

      for (const series of chart.series.slice()) {
         if (!wanted.has(String(series.options.id))) series.remove(false, false);
      }

      for (const entity of entities) {
         const data = timeline.map(
            ({ t, cycle }) =>
               [t, cycle ? cycleValue(kind, entity.members, cycle) : null] as [number, number | null],
         );
         const series = chart.get(entity.id) as Highcharts.Series | undefined;
         if (!series) {
            chart.addSeries(
               {
                  type: 'spline',
                  id: entity.id,
                  name: entity.label,
                  color: entity.color,
                  dashStyle: entity.dash as Highcharts.DashStyleValue,
                  visible: !hidden.has(entity.id),
                  data,
               },
               false,
               false,
            );
            continue;
         }
         if (
            series.color !== entity.color ||
            series.name !== entity.label ||
            (series.options as Highcharts.SeriesSplineOptions).dashStyle !== entity.dash
         ) {
            series.update(
               {
                  type: 'spline',
                  color: entity.color,
                  name: entity.label,
                  dashStyle: entity.dash as Highcharts.DashStyleValue,
               },
               false,
            );
         }
         if (series.visible === hidden.has(entity.id)) series.setVisible(!hidden.has(entity.id), false);
         series.setData(data, false, false, false);
      }

      // History ranges show their whole window, so a week with two hours of data looks like what it is.
      const history = range === 'live' ? null : this.activeHistory();
      const window = history ? `${history.fromMs}-${history.toMs}` : '';
      if (this.appliedWindow !== window) {
         this.appliedWindow = window;
         chart.xAxis[0]?.update({ min: history?.fromMs ?? null, max: history?.toMs ?? null }, false);
      }

      // The label formatter reads the current metric; the axis only has to be rebuilt when it changes.
      if (this.renderedKind !== kind) {
         this.renderedKind = kind;
         chart.yAxis[0]?.update({}, false);
      }
      chart.redraw(false);
   }

   private applyTheme(): void {
      const { text, surface, tooltip, grid } = this.colors;
      const label = { color: text, fontSize: '11px', opacity: 0.75 };
      this.splitChart.ref?.update(
         {
            tooltip: { backgroundColor: tooltip },
            plotOptions: { pie: { borderColor: surface } },
         },
         false,
      );
      this.trendChart.ref?.update(
         {
            chart: { resetZoomButton: resetZoomButton(this.colors) },
            tooltip: { backgroundColor: tooltip },
            xAxis: { labels: { style: label } },
            yAxis: { labels: { style: label }, gridLineColor: grid },
         },
         false,
      );
   }

   private splitOptions(): AngularChartOptions {
      const kindNow = () => this.metric();
      const textColor = () => this.colors.text;
      const solo = (id: string) => this.solo(id);
      return {
         chart: {
            type: 'pie',
            backgroundColor: 'transparent',
            animation: false,
            spacing: [0, 0, 0, 0],
            style: { fontFamily: CHART_FONT_FAMILY },
         },
         title: { text: '' },
         lang: { ...HU_CHART_LANG, noData: '' },
         tooltip: {
            useHTML: true,
            padding: 0,
            outside: true,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: 'rgba(128,128,128,0.25)',
            backgroundColor: this.colors.tooltip,
            shadow: { color: 'rgba(0,0,0,0.3)', offsetY: 6, width: 24, opacity: 0.15 },
            formatter(this: Highcharts.Point) {
               const kind = kindNow();
               return renderTooltipCard(
                  METRIC_LABELS[kind],
                  [
                     {
                        color: String(this.color),
                        label: String(this.name),
                        value: formatMetric(kind, this.y ?? 0),
                     },
                  ],
                  textColor(),
                  `${(this.percentage ?? 0).toFixed(1).replace('.', ',')}% a látható összegből`,
               );
            },
         },
         legend: { enabled: false },
         plotOptions: {
            pie: {
               innerSize: '68%',
               size: '100%',
               borderWidth: 2,
               borderRadius: 4,
               borderColor: this.colors.surface,
               dataLabels: { enabled: false },
               showInLegend: false,
               animation: false,
               states: { hover: { halo: { size: 5 } }, inactive: { opacity: 0.35 } },
               point: {
                  events: {
                     click(this: Highcharts.Point) {
                        solo(String(this.options.id));
                     },
                  },
               },
               cursor: 'pointer',
            },
         },
         series: [{ type: 'pie', name: '', data: [] }],
         credits: { enabled: false },
      } as AngularChartOptions;
   }

   private trendOptions(): AngularChartOptions {
      const kindNow = () => this.metric();
      const textColor = () => this.colors.text;
      const spanNow = () => this.spanMs();
      const label = { color: this.colors.text, fontSize: '11px', opacity: 0.75 };
      return {
         chart: {
            backgroundColor: 'transparent',
            animation: false,
            spacing: [10, 6, 6, 2],
            style: { fontFamily: CHART_FONT_FAMILY },
            zooming: chartZooming(),
            resetZoomButton: resetZoomButton(this.colors),
         },
         title: { text: '' },
         lang: HU_CHART_LANG,
         time: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
         legend: { enabled: false },
         credits: { enabled: false },
         xAxis: {
            type: 'datetime',
            lineColor: 'transparent',
            tickLength: 0,
            tickPixelInterval: 90,
            crosshair: { width: 1, color: 'rgba(128, 128, 128, 0.4)', dashStyle: 'Solid' },
            labels: {
               style: label,
               formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                  return formatChartTick(Number(this.value), spanNow());
               },
            },
         },
         yAxis: {
            title: { text: '' },
            min: 0,
            softMax: 1,
            tickPixelInterval: 48,
            gridLineColor: this.colors.grid,
            gridLineDashStyle: 'Dot',
            labels: {
               style: label,
               formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                  return formatMetric(kindNow(), Number(this.value));
               },
            },
         },
         tooltip: {
            shared: true,
            useHTML: true,
            outside: true,
            padding: 0,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: 'rgba(128, 128, 128, 0.25)',
            backgroundColor: this.colors.tooltip,
            shadow: { color: 'rgba(0, 0, 0, 0.3)', offsetY: 6, width: 24, opacity: 0.15 },
            formatter(this: Highcharts.Point) {
               const kind = kindNow();
               const points = [...(this.points ?? [this])].filter((p) => p.y != null);
               points.sort((a, b) => (b.y ?? 0) - (a.y ?? 0));
               const sum = points.reduce((acc, p) => acc + (p.y ?? 0), 0);
               return renderTooltipCard(
                  formatChartTime(Number(this.x), spanNow()),
                  points.map((p) => ({
                     color: String(p.color),
                     label: p.series.name,
                     value: formatMetric(kind, p.y ?? 0),
                  })),
                  textColor(),
                  points.length > 1 ? `Összesen: ${formatMetric(kind, sum)}` : undefined,
               );
            },
         },
         plotOptions: {
            series: {
               animation: false,
               lineWidth: 2,
               connectNulls: false,
               marker: { enabled: false, radius: 3, states: { hover: { enabled: true, radius: 4 } } },
               states: { hover: { lineWidthPlus: 1 }, inactive: { opacity: 0.2 } },
               events: {
                  legendItemClick: () => false,
               },
            },
         },
         series: [],
      } as AngularChartOptions;
   }

   // #endregion Rendering
}

function sumMembers(members: readonly string[], usage: ReadonlyMap<string, ServiceUsage>): ServiceUsage {
   const total = emptyUsage();
   for (const name of members) {
      const u = usage.get(name);
      if (u) addUsage(total, u);
   }
   return total;
}

function cycleValue(
   kind: ContainerMetricKind,
   members: readonly string[],
   cycle: MetricsCycle,
): number | null {
   let present = false;
   const total = emptyUsage();
   for (const name of members) {
      const u = cycle.services.get(name);
      if (u) {
         addUsage(total, u);
         present = true;
      }
   }
   return present ? metricValue(kind, total) : null;
}

/** Cycles in order, with an empty entry in every gap, so the lines break there instead of bridging an outage. */
function buildTimeline(
   cycles: readonly MetricsCycle[],
   maxGapMs: number,
   stepMs: number,
): { t: number; cycle: MetricsCycle | null }[] {
   const timeline: { t: number; cycle: MetricsCycle | null }[] = [];
   let prev: number | null = null;
   for (const cycle of cycles) {
      if (prev !== null && cycle.t - prev > maxGapMs) timeline.push({ t: prev + stepMs, cycle: null });
      timeline.push({ t: cycle.t, cycle });
      prev = cycle.t;
   }
   return timeline;
}

/** "30 másodperces", "20,5 perces". */
function resolutionLabel(ms: number): string {
   const seconds = Math.round(ms / 1000);
   if (seconds < 60) return `${seconds} másodperces`;
   const minutes = seconds / 60;
   return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1).replace('.', ',')} perces`;
}

function resetZoomButton(colors: ChartColors): Highcharts.ChartResetZoomButtonOptions {
   return {
      theme: {
         fill: 'transparent',
         stroke: colors.text,
         r: 14,
         style: { color: colors.text, fontSize: '11px', fontWeight: '600' },
         states: { hover: { fill: colors.text, style: { color: colors.tooltip } } },
      },
   };
}

function readColors(): ChartColors {
   const cs = getComputedStyle(document.documentElement);
   const read = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
   return {
      text: read('--bs-primary', '#ff9d00'),
      surface: read('--bs-body-bg', '#222222'),
      tooltip: read('--chart-background', '#3c4248'),
      grid: 'rgba(128, 128, 128, 0.22)',
   };
}
