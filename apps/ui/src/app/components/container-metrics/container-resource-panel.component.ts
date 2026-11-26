import {
   ChangeDetectionStrategy,
   Component,
   computed,
   effect,
   input,
   signal,
   untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type {
   ContainerChartEntity,
   ContainerLegendRow,
   ContainerMetricKind,
   MetricsCycle,
   ServiceUsage,
} from '@app/types/container-metrics.type';
import type { AngularChartOptions } from '@app/types/chart.type';
import { CHART_FONT_FAMILY, HU_CHART_LANG, renderTooltipCard } from '@helpers/area-chart.helper';
import {
   METRIC_LABELS,
   addUsage,
   emptyUsage,
   formatMetric,
   metricDetail,
   metricValue,
} from '@helpers/container-metrics.helper';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';
import { fromEvent } from 'rxjs';
import { UiSegmentedComponent, UiSegmentedOption } from '../ui/segmented/ui-segmented.component';

const timeFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });
const tooltipTimeFormat = new Intl.DateTimeFormat('hu-HU', {
   hour: '2-digit',
   minute: '2-digit',
   second: '2-digit',
});

type ChartColors = {
   text: string;
   surface: string;
   tooltip: string;
   grid: string;
};

/**
 * Split (donut) and trend (lines over the last hour) of one metric across the services, with one HTML legend for
 * both. The legend rows are buttons: clicking hides a service in both charts, hovering highlights it.
 */
@Component({
   selector: 'regor-container-resource-panel',
   templateUrl: './container-resource-panel.component.html',
   styleUrls: ['./container-resource-panel.component.scss'],
   imports: [DecimalPipe, FaIconComponent, ChartModule, UiSegmentedComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContainerResourcePanelComponent {
   public readonly entities = input.required<readonly ContainerChartEntity[]>();
   /** Usage of the reporting replicas, per service name. */
   public readonly current = input.required<ReadonlyMap<string, ServiceUsage>>();
   public readonly cycles = input.required<readonly MetricsCycle[]>();
   public readonly dark = input.required<boolean>();

   public readonly metric = signal<ContainerMetricKind>('cpu');
   public readonly hidden = signal<ReadonlySet<string>>(new Set());

   public readonly metricOptions: UiSegmentedOption[] = [
      { id: 'cpu', label: 'CPU', icon: ['fas', 'microchip'] },
      { id: 'memory', label: 'Memória', icon: ['fas', 'memory'] },
      { id: 'network', label: 'Hálózat', icon: ['fas', 'network-wired'] },
      { id: 'disk', label: 'Lemez', icon: ['fas', 'hard-drive'] },
   ];

   public readonly splitChart: Chart;
   public readonly trendChart: Chart;

   /** Current usage per chart entity ("Egyéb" sums its members). */
   private readonly entityUsage = computed(() => {
      const current = this.current();
      return new Map(this.entities().map((e) => [e.id, sumMembers(e.members, current)] as const));
   });

   public readonly legend = computed<ContainerLegendRow[]>(() => {
      const kind = this.metric();
      const hidden = this.hidden();
      const usage = this.entityUsage();
      const rows = this.entities().map((entity) => {
         const u = usage.get(entity.id) ?? emptyUsage();
         return { entity, u, value: metricValue(kind, u) };
      });
      const total = rows.reduce((sum, r) => (hidden.has(r.entity.id) ? sum : sum + (r.value ?? 0)), 0);

      return rows.map(({ entity, u, value }) => {
         const isHidden = hidden.has(entity.id);
         const members = entity.members.length > 1 ? ` (${entity.members.join(', ')})` : '';
         return {
            id: entity.id,
            label: entity.label,
            icon: entity.icon,
            color: entity.color,
            value: u.replicas === 0 ? '—' : value === null ? '…' : formatMetric(kind, value),
            detail: u.replicas === 0 ? 'nem jelent' : metricDetail(kind, u),
            share: !isHidden && total > 0 && value !== null ? (value / total) * 100 : null,
            hidden: isHidden,
            title: `${entity.label}${members}: ${isHidden ? 'megjelenítés' : 'elrejtés'}`,
         };
      });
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
   public readonly hasTrend = computed(() => this.cycles().length >= 2);
   public readonly anyHidden = computed(() => this.hidden().size > 0);

   private renderQueued = false;
   private renderedKind: ContainerMetricKind | null = null;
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
         this.cycles();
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

      // A background tab skips the redraws; catch up when it is visible again.
      fromEvent(document, 'visibilitychange')
         .pipe(takeUntilDestroyed())
         .subscribe(() => document.visibilityState === 'visible' && this.scheduleRender());
   }

   // #region Legend

   public setMetric(id: string): void {
      this.metric.set(id as ContainerMetricKind);
   }

   public toggle(id: string): void {
      this.hidden.update((set) => {
         const next = new Set(set);
         if (!next.delete(id)) next.add(id);
         // Hiding the last visible entity would leave both charts empty; show everything again instead.
         return next.size >= this.entities().length ? new Set() : next;
      });
   }

   public showAll(): void {
      this.hidden.set(new Set());
   }

   /** Only this entity stays visible; again on the same one shows everything. */
   public solo(id: string): void {
      const others = this.entities()
         .map((e) => e.id)
         .filter((e) => e !== id);
      const alreadySolo = others.every((e) => this.hidden().has(e)) && !this.hidden().has(id);
      this.hidden.set(alreadySolo ? new Set() : new Set(others));
   }

   public highlight(id: string | null): void {
      const trend = this.trendChart.ref;
      if (trend) {
         for (const series of trend.series) {
            series.setState(id === null ? '' : series.options.id === id ? 'hover' : 'inactive', true);
         }
      }
      const split = this.splitChart.ref;
      if (split?.series[0]) {
         for (const point of split.series[0].points) {
            point.setState(id !== null && point.options.id === id ? 'hover' : '');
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
      const cycles = this.cycles();
      const entities = this.entities();
      const wanted = new Set(entities.map((e) => e.id));

      for (const series of chart.series.slice()) {
         if (!wanted.has(String(series.options.id))) series.remove(false, false);
      }

      for (const entity of entities) {
         const data = cycles.map(
            (cycle) => [cycle.t, cycleValue(kind, entity.members, cycle)] as [number, number | null],
         );
         const series = chart.get(entity.id) as Highcharts.Series | undefined;
         if (!series) {
            chart.addSeries(
               {
                  type: 'spline',
                  id: entity.id,
                  name: entity.label,
                  color: entity.color,
                  visible: !hidden.has(entity.id),
                  data,
               },
               false,
               false,
            );
            continue;
         }
         if (series.color !== entity.color || series.name !== entity.label) {
            series.update({ type: 'spline', color: entity.color, name: entity.label }, false);
         }
         if (series.visible === hidden.has(entity.id)) series.setVisible(!hidden.has(entity.id), false);
         series.setData(data, false, false, false);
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
      const label = { color: this.colors.text, fontSize: '11px', opacity: 0.75 };
      return {
         chart: {
            backgroundColor: 'transparent',
            animation: false,
            spacing: [10, 6, 6, 2],
            style: { fontFamily: CHART_FONT_FAMILY },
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
                  return timeFormat.format(Number(this.value));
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
                  tooltipTimeFormat.format(Number(this.x)),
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
