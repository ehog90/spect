import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
   areaSeries,
   baseAreaChartOptions,
   formatTooltipTime,
   renderTooltipCard,
} from '@app/helpers/area-chart.helper';
import {
   OutdatedUsersSnapshotPoint,
   OutdatedUsersSnapshotSeries,
   UserBackfillSeries,
} from '@app/types/backfill.type';
import { AngularChartOptions } from '@app/types/chart.type';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';

const PRIMARY_COLOR_FALLBACK = '#ff9d00';
const TOTAL_COLOR = '#4dabf7';
const PROGRESS_COLOR = '#b197fc';
const RUN_TIME_COLOR = '#20c997';

const STATUS_LABELS: Record<OutdatedUsersSnapshotPoint['status'], string> = {
   pending: 'Várakozik',
   counting: 'Számlálás',
   in_progress: 'Folyamatban',
   completed: 'Kész',
   failed: 'Sikertelen',
   cancelled: 'Megszakítva',
};

/** Display names for the series; the API only sends English ones. */
const SERIES_LABELS: Record<UserBackfillSeries, string> = {
   TotalUsers: 'Összes felhasználó',
   ProcessedUsers: 'Feldolgozott felhasználók',
   ProgressPercent: 'Haladás (%)',
   RunTimeSec: 'Futási idő (mp)',
};

/** Index into the chart's `yAxis` array for each series. */
const Y_AXIS_INDEX: Record<UserBackfillSeries, number> = {
   TotalUsers: 0,
   ProcessedUsers: 0,
   ProgressPercent: 1,
   RunTimeSec: 2,
};

const countFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });
const decimalFormat = new Intl.NumberFormat('hu-HU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function formatSeriesValue(kind: UserBackfillSeries, value: number): string {
   switch (kind) {
      case 'ProgressPercent':
         return `${decimalFormat.format(value)}%`;
      case 'RunTimeSec':
         return `${decimalFormat.format(value)} mp`;
      default:
         return countFormat.format(value);
   }
}

function seriesColor(kind: UserBackfillSeries, mainColor: string): string {
   switch (kind) {
      case 'TotalUsers':
         return TOTAL_COLOR;
      case 'ProgressPercent':
         return PROGRESS_COLOR;
      case 'RunTimeSec':
         return RUN_TIME_COLOR;
      default:
         return mainColor;
   }
}

/** The series id is set to the `UserBackfillSeries` key when the chart is built. */
function seriesKind(point: Highcharts.Point): UserBackfillSeries {
   return point.series.options.id as UserBackfillSeries;
}

function renderTooltip(
   hovered: Highcharts.Point,
   snapshots: Map<number, OutdatedUsersSnapshotPoint>,
   textColor: string,
): string {
   const snapshot = snapshots.get(hovered.x);
   const rows = (hovered.points ?? [hovered])
      .filter((point) => point.y != null)
      .map((point) => ({
         color: String(point.color),
         label: point.series.name,
         value: formatSeriesValue(seriesKind(point), point.y ?? 0),
      }));
   const footer = snapshot ? `${STATUS_LABELS[snapshot.status]} · ${snapshot.snapshotId}` : undefined;

   return renderTooltipCard(formatTooltipTime(hovered.x), rows, textColor, footer);
}

@Component({
   selector: 'regor-user-backfill-runs-chart',
   template: `
      @if (hasData()) {
         <div
            [chart]="chart()"
            class="ubr-chart"
            role="img"
            aria-label="Felhasználói adatok visszatöltésének korábbi futásai"
         ></div>
      } @else if (series()) {
         <p class="ubr-empty">Még nincs korábbi futás.</p>
      } @else {
         <div class="shimmer ubr-loading" role="status" aria-label="Diagram betöltése"></div>
      }
   `,
   styleUrl: './user-backfill-runs-chart.component.scss',
   imports: [ChartModule],
})
export class UserBackfillRunsChartComponent {
   private readonly themeService = inject(ThemeService);

   /** `null` while loading; an empty list (or series without points) shows the empty state. */
   public readonly series = input<OutdatedUsersSnapshotSeries[] | null | undefined>(undefined);

   // Bumped on theme change: colours are read from CSS variables, so the chart has to be rebuilt.
   private readonly themeTick = signal(0);

   public readonly hasData = computed(() => (this.series() ?? []).some((entry) => entry.data.length > 0));

   public readonly chart = computed(() => {
      this.themeTick();
      return this.createChart(this.series() ?? []);
   });

   constructor() {
      this.themeService.themeChanged
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.themeTick.update((tick) => tick + 1));
   }

   private createChart(series: OutdatedUsersSnapshotSeries[]): Chart {
      const colors = this.themeService.colors;
      const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--bs-primary').trim();
      const mainColor = primaryColor || PRIMARY_COLOR_FALLBACK;
      const labelStyle = { color: mainColor, fontSize: '11px', opacity: 0.75 };

      // Every series shares the snapshot x values, so the first series with points is enough for tooltips.
      const snapshots = new Map<number, OutdatedUsersSnapshotPoint>(
         (series.find((entry) => entry.data.length > 0)?.data ?? []).map((point) => [point.x, point]),
      );

      // On phones the two right-hand axes would eat the plot width; the tooltip carries those values instead.
      const base = baseAreaChartOptions(mainColor, colors.backgroundColor, {
         yAxis: [
            { labels: { style: { ...labelStyle, fontSize: '10px' } } },
            { visible: false },
            { visible: false },
         ],
      });

      const hiddenGrid = { gridLineWidth: 0, tickLength: 0, lineWidth: 0 };

      return new Chart({
         ...base,
         yAxis: [
            {
               title: { text: undefined },
               min: 0,
               tickLength: 0,
               lineWidth: 0,
               gridLineColor: 'rgba(128, 128, 128, 0.12)',
               labels: {
                  style: labelStyle,
                  formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                     return countFormat.format(Number(this.value));
                  },
               },
            },
            // Progress is a percentage, so it gets its own fixed 0–100 scale instead of sharing the user counts.
            {
               ...hiddenGrid,
               title: { text: undefined },
               min: 0,
               max: 100,
               opposite: true,
               labels: {
                  style: labelStyle,
                  formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                     return `${this.value}%`;
                  },
               },
            },
            // Run time is in seconds on its own scale; the offset keeps it clear of the progress axis labels.
            {
               ...hiddenGrid,
               title: { text: undefined },
               min: 0,
               opposite: true,
               offset: 44,
               labels: {
                  style: labelStyle,
                  formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                     return `${this.value} mp`;
                  },
               },
            },
         ],
         tooltip: {
            ...base.tooltip,
            formatter(this: Highcharts.Point) {
               return renderTooltip(this, snapshots, mainColor);
            },
         },
         series: series.map((entry) =>
            areaSeries({
               id: entry.series,
               name: SERIES_LABELS[entry.series] ?? entry.name,
               yAxis: Y_AXIS_INDEX[entry.series],
               color: seriesColor(entry.series, mainColor),
               fillOpacity: entry.series === 'ProcessedUsers' || entry.series === 'TotalUsers' ? 0.28 : 0.1,
               dashStyle: entry.series === 'ProgressPercent' ? 'ShortDash' : undefined,
               data: entry.data.map((point) => ({ x: point.x, y: point.y })),
            }),
         ),
      } as AngularChartOptions);
   }
}
