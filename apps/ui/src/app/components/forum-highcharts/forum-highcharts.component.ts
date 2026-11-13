import {
   ChangeDetectorRef,
   Component,
   OnInit,
   computed,
   effect,
   inject,
   input,
   untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChartType } from '@app/types/chart.type';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';
import { take } from 'rxjs/operators';

import { HighchartsForumData } from '@app/types/chart.type';
import { Theme } from '@app/types/theme.type';
import { Store } from '@ngxs/store';
import { ChartState } from '@app/store/chart/chart.state';
import { SettingsState } from '@app/store/settings/settings.state';
import { buildTimeBands } from './chart-time-bands';

const lineStyle: Omit<Highcharts.SeriesLineOptions, 'type'> = {
   lineWidth: 1.8,
   linecap: 'round',
   marker: {
      enabled: false,
      states: { hover: { enabled: true, radius: 3 } },
   },
};

// Stacked, so the total at each point reads as the sum of the forums.
const areaStyle: Omit<Highcharts.SeriesAreaOptions, 'type'> = {
   ...lineStyle,
   stacking: 'normal',
   lineWidth: 1.5,
   fillOpacity: 0.8,
};

const columnStyle: Omit<Highcharts.SeriesColumnOptions, 'type'> = {
   stacking: 'normal',
   borderWidth: 0,
   pointPadding: 0.05,
   groupPadding: 0,
};

const HIGHCHARTS_TYPE: Record<ChartType, 'line' | 'spline' | 'area' | 'areaspline' | 'column'> = {
   [ChartType.Line]: 'line',
   [ChartType.Spline]: 'spline',
   [ChartType.Area]: 'area',
   [ChartType.Areaspline]: 'areaspline',
   [ChartType.Column]: 'column',
};

// Falls back to a line for a stored chart type that no longer exists (e.g. a removed option).
const toHighchartsType = (type: ChartType): (typeof HIGHCHARTS_TYPE)[ChartType] =>
   HIGHCHARTS_TYPE[type] ?? 'line';

const SUBTITLE_WITH_SUN = '▲ napkelte · ▼ napnyugta · sötét sáv: nappal · mozgóátlag szerint';
const SUBTITLE_WITHOUT_SUN = 'mozgóátlag szerint';

const tooltipTimeFormat = new Intl.DateTimeFormat('hu-HU', {
   weekday: 'long',
   month: 'short',
   day: 'numeric',
   hour: '2-digit',
   minute: '2-digit',
});
const axisDayFormat = new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric' });
const axisClockFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });
const tooltipValueFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 2 });

function timeAxisLabel(value: number): string {
   const date = new Date(value);
   const atMidnight = date.getHours() === 0 && date.getMinutes() === 0;
   return atMidnight ? axisDayFormat.format(date) : axisClockFormat.format(date);
}

function escapeHtml(value: string): string {
   return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
}

function renderTooltip(hovered: Highcharts.Point, colors: Theme): string {
   const points = (hovered.points ?? [hovered])
      .slice()
      .sort((a, b) => a.series.name.localeCompare(b.series.name, 'hu'));
   const total = points.reduce((sum, point) => sum + (point.y ?? 0), 0);
   const rows = points
      .map(
         (point) => `<div style="display:flex;align-items:center;gap:8px;margin:4px 0">
   <span style="flex:none;width:8px;height:8px;border-radius:50%;background:${escapeHtml(String(point.color))}"></span>
   <span style="flex:1;min-width:0;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(point.series.name)}</span>
   <span style="font-variant-numeric:tabular-nums;font-weight:700">${tooltipValueFormat.format(point.y ?? 0)}</span>
</div>`,
      )
      .join('');
   const empty = `<div style="opacity:0.7">Nincs komment ebben az időpontban</div>`;
   const footer =
      points.length > 1
         ? `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:6px;padding-top:6px;border-top:1px solid rgba(128,128,128,0.25);font-weight:700">
   <span>Összesen</span>
   <span style="font-variant-numeric:tabular-nums">${tooltipValueFormat.format(total)}</span>
</div>`
         : '';

   return `<div style="min-width:180px;padding:10px 14px;color:${colors.chartMain};font:600 0.8rem manrope, sans-serif">
   <div style="opacity:0.7;font-size:0.75rem;margin-bottom:6px">${tooltipTimeFormat.format(new Date(hovered.x))}</div>
   ${points.length ? rows : empty}
   ${footer}
</div>`;
}

@Component({
   selector: 'regor-forum-highcharts',
   template: `
      <div class="chart-wrapper" [attr.aria-busy]="loading()">
         <div [chart]="chart" class="chart-container" [class.is-loading]="loading()"></div>
         @if (loading()) {
            <div class="chart-loading" role="status" aria-live="polite">
               <div class="chart-skeleton" aria-hidden="true">
                  @for (bar of skeletonBars; track $index) {
                     <span [style.height.%]="bar"></span>
                  }
               </div>
               <div class="chart-loading-label">
                  <span class="chart-spinner" aria-hidden="true"></span>
                  Grafikon töltése...
               </div>
            </div>
         }
      </div>
   `,
   styleUrls: ['./forum-highcharts.component.scss'],
   imports: [ChartModule],
})
export class ForumHighchartsComponent implements OnInit {
   private readonly themeService = inject(ThemeService);
   private readonly store = inject(Store);
   private readonly changeDetectorRef = inject(ChangeDetectorRef);
   private activeType: ChartType | null = null;
   private highchartsRef: Highcharts.Chart | null = null;

   // #region Properties (7)

   public chart: Chart;
   public readonly skeletonBars = [35, 55, 42, 68, 50, 78, 60, 85, 52, 70, 45, 62];
   public readonly hiddenForumIds = this.store.selectSignal(ChartState.getHiddenForumIds);
   public readonly sunTimesEnabled = this.store.selectSignal(SettingsState.getSunTimesEnabled);
   public readonly sunLocation = this.store.selectSignal(SettingsState.getSunLocation);
   public readonly hours = input<number>();
   public readonly loading = input(false);
   public readonly originalData = input<HighchartsForumData[]>([]);
   public readonly resolution = input(30);
   public readonly type = input<ChartType>(ChartType.Line);

   // Visibility is intentionally not part of this computed: toggling a forum must not re-aggregate the data.
   private readonly aggregatedData = computed(() =>
      this.aggregateData(this.originalData(), this.resolution()),
   );

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {
      effect(() => {
         const type = this.type();
         const series = this.aggregatedData();
         if (!this.chart) {
            return;
         }
         if (type !== this.activeType) {
            this.createChart(type);
            this.activeType = type;
         }
         this.displayAllSeries(series);
      });

      effect(() => {
         const hidden = new Set(this.hiddenForumIds());
         this.applyVisibility(hidden);
      });

      effect(() => {
         this.sunTimesEnabled();
         this.sunLocation();
         untracked(() => this.refreshTimeBands());
      });

      this.themeService.themeChanged.pipe(takeUntilDestroyed()).subscribe(() => this.refreshChart());
   }

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public createChart(type: ChartType = this.type()) {
      const colors = this.themeService.colors;
      this.highchartsRef = null;
      this.chart = new Chart({
         time: {
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
         },
         chart: {
            backgroundColor: 'transparent',
            animation: false,
            type: toHighchartsType(type),
            spacing: [16, 12, 12, 8],
            style: { fontFamily: 'manrope, sans-serif' },
         },
         title: {
            text: '',
         },
         yAxis: {
            gridLineColor: 'rgba(128, 128, 128, 0.16)',
            gridLineDashStyle: 'Dash',
            lineWidth: 0,
            tickLength: 0,
            title: {
               text: null,
            },
            labels: {
               formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                  return tooltipValueFormat.format(Number(this.value));
               },
               style: {
                  color: this.themeService.colors.chartMain,
                  fontSize: '12px',
               },
            },
         },
         xAxis: [
            {
               type: 'datetime',
               lineColor: 'transparent',
               id: 'comments',
               gridLineColor: 'rgba(128, 128, 128, 0.12)',
               tickLength: 0,
               crosshair: {
                  width: 1,
                  color: 'rgba(128, 128, 128, 0.45)',
                  dashStyle: 'ShortDot',
               },
               title: {
                  text: null,
               },
               labels: {
                  formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                     return timeAxisLabel(Number(this.value));
                  },
                  style: {
                     color: this.themeService.colors.chartMain,
                     fontSize: '12px',
                  },
               },
            },
            {
               type: 'datetime',
               id: 'top-threads',
               lineColor: 'transparent',
               visible: true,
               title: {
                  style: {
                     visibility: 'hidden',
                  },
               },
            },
         ],
         subtitle: {
            align: 'left',
            style: {
               color: this.themeService.colors.chartMain,
               opacity: 0.75,
               font: '500 12px "manrope", sans-serif',
            },
         },

         legend: {
            enabled: false,
            align: 'center',
            itemDistance: 16,
            itemStyle: {
               font: '600 0.85rem "manrope", sans-serif',
               color: this.themeService.colors.chartMain,
            },
            itemHoverStyle: {
               color: this.themeService.colors.chartMain,
            },
         },
         tooltip: {
            enabled: true,
            shared: true,
            useHTML: true,
            padding: 0,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: 'rgba(128, 128, 128, 0.25)',
            backgroundColor: colors.backgroundColor,
            shadow: {
               color: 'rgba(0, 0, 0, 0.25)',
               offsetY: 4,
               width: 16,
               opacity: 0.15,
            },
            formatter(this: Highcharts.Point) {
               return renderTooltip(this, colors);
            },
         },
         plotOptions: {
            area: { ...areaStyle, lineWidth: 0 },
            areaspline: { ...areaStyle, lineWidth: 0 },
            column: { ...columnStyle },
            line: { ...lineStyle },
            spline: { ...lineStyle },
            series: {
               animation: false,
               states: {
                  inactive: {
                     opacity: 0.65,
                  },
               },
            },
         },
         credits: {
            enabled: false,
         },
      });
      this.changeDetectorRef.markForCheck();
      this.chart.ref$.pipe(take(1)).subscribe((ref) => (this.highchartsRef = ref));
   }

   public ngOnInit(): void {
      const type = this.type();
      this.activeType = type;
      this.createChart(type);
      this.displayAllSeries(this.aggregatedData());
   }

   // #endregion Public Methods (3)

   // #region Private Methods (4)

   private applyVisibility(hidden: Set<string>): void {
      const ref = this.highchartsRef;
      if (!ref) {
         return;
      }
      for (const series of ref.series) {
         const visible = !hidden.has(String(series.options.id));
         if (series.visible !== visible) {
            series.setVisible(visible, false);
         }
      }
      ref.redraw(false);
   }

   private displayAllSeries(series: HighchartsForumData[]): void {
      this.chart.ref$.pipe(take(1)).subscribe((ref) => {
         const currentIds = ref.series.map((serie) => serie.options.id);
         const sameLayout =
            currentIds.length === series.length &&
            series.every((serie, index) => currentIds[index] === serie.key);

         if (sameLayout) {
            series.forEach((serie, index) => ref.series[index].setData(serie.data, false, false, false));
         } else {
            const hidden = new Set(this.store.selectSnapshot(ChartState.getHiddenForumIds));
            const chartSeries: Highcharts.SeriesOptionsType[] = series.map((serie) => ({
               id: serie.key,
               type: toHighchartsType(this.type()),
               name: serie.name,
               color: serie.color,
               visible: !hidden.has(serie.key),
               data: serie.data,
            }));
            ref.update({ series: chartSeries }, false, true, false);
         }
         this.applyTimeBands(ref, series);
         ref.redraw(false);
      });
   }

   private applyTimeBands(ref: Highcharts.Chart, series: HighchartsForumData[]): void {
      const showSun = this.store.selectSnapshot(SettingsState.getSunTimesEnabled);
      const range = series.reduce(
         (acc, serie) =>
            serie.data.reduce(
               (bounds, [x]) => ({ min: Math.min(bounds.min, x), max: Math.max(bounds.max, x) }),
               acc,
            ),
         { min: Infinity, max: -Infinity },
      );
      if (!Number.isFinite(range.min) || !Number.isFinite(range.max)) {
         return;
      }
      const bands = buildTimeBands(
         range.min,
         range.max,
         this.themeService.colors,
         showSun,
         this.store.selectSnapshot(SettingsState.getSunLocation),
      );
      ref.xAxis[0].update({ plotBands: bands.plotBands, plotLines: bands.plotLines }, false);
      ref.setSubtitle({ text: showSun ? SUBTITLE_WITH_SUN : SUBTITLE_WITHOUT_SUN });
   }

   private refreshTimeBands(): void {
      const ref = this.highchartsRef;
      if (!ref) {
         return;
      }
      this.applyTimeBands(ref, this.aggregatedData());
      ref.redraw(false);
   }

   private refreshChart(): void {
      const type = this.type();
      this.activeType = type;
      this.createChart(type);
      this.displayAllSeries(this.aggregatedData());
   }

   private aggregateData(
      originalData: HighchartsForumData[],
      resolutionValue: number,
   ): HighchartsForumData[] {
      const resolution = Number(resolutionValue);
      if (!Number.isInteger(resolution) || resolution < 1) {
         throw new RangeError('Chart resolution must be a positive integer.');
      }

      return originalData.map((serie) => {
         if (resolution === 1) {
            return serie;
         }

         const data: [number, number][] = [];
         for (let index = 0; index + resolution <= serie.data.length; index += resolution) {
            const point = serie.data[index];
            data.push([point[0], point[1] / resolution]);
         }

         return { ...serie, data };
      });
   }

   // #endregion Private Methods (4)
}
