import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { OutdatedUsersSnapshotPoint, OutdatedUsersSnapshotSeries } from '@app/types/backfill.type';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';

const PRIMARY_COLOR_FALLBACK = '#ff9d00';
const TOTAL_COLOR = '#4dabf7';
const PROGRESS_COLOR = '#b197fc';
const PROGRESS_SERIES_NAME = 'Progress (%)';
const FONT_FAMILY = 'manrope, sans-serif';

const STATUS_LABELS: Record<OutdatedUsersSnapshotPoint['status'], string> = {
   pending: 'Várakozik',
   in_progress: 'Folyamatban',
   completed: 'Kész',
   failed: 'Sikertelen',
};

const tooltipTimeFormat = new Intl.DateTimeFormat('hu-HU', {
   year: 'numeric',
   month: 'long',
   day: 'numeric',
   hour: '2-digit',
   minute: '2-digit',
});
const axisDateFormat = new Intl.DateTimeFormat('hu-HU', { year: '2-digit', month: 'short', day: 'numeric' });
const countFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });
const percentFormat = new Intl.NumberFormat('hu-HU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function escapeHtml(value: string): string {
   return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
}

function formatSeriesValue(seriesName: string, value: number): string {
   return seriesName === PROGRESS_SERIES_NAME ? `${percentFormat.format(value)}%` : countFormat.format(value);
}

function seriesColor(seriesName: string, mainColor: string): string {
   if (seriesName === PROGRESS_SERIES_NAME) {
      return PROGRESS_COLOR;
   }
   return seriesName === 'Total users' ? TOTAL_COLOR : mainColor;
}

function renderTooltip(
   hovered: Highcharts.Point,
   snapshots: Map<number, OutdatedUsersSnapshotPoint>,
   textColor: string,
): string {
   const points = hovered.points ?? [hovered];
   const snapshot = snapshots.get(hovered.x);
   const rows = points
      .filter((point) => point.y != null)
      .map(
         (point) => `<div style="display:flex;align-items:center;gap:8px;margin:4px 0">
   <span style="flex:none;width:8px;height:8px;border-radius:50%;background:${escapeHtml(String(point.color))}"></span>
   <span style="flex:1;min-width:0">${escapeHtml(point.series.name)}</span>
   <span style="font-variant-numeric:tabular-nums;font-weight:700">${formatSeriesValue(point.series.name, point.y ?? 0)}</span>
</div>`,
      )
      .join('');
   const footer = snapshot
      ? `<div style="opacity:0.7;font-size:0.75rem;margin-top:6px">${escapeHtml(STATUS_LABELS[snapshot.status])} · ${escapeHtml(snapshot.snapshotId)}</div>`
      : '';

   return `<div style="min-width:200px;padding:10px 14px;color:${textColor};font:600 0.8rem ${FONT_FAMILY}">
   <div style="opacity:0.7;font-size:0.75rem;margin-bottom:6px">${tooltipTimeFormat.format(new Date(hovered.x))}</div>
   ${rows}
   ${footer}
</div>`;
}

@Component({
   selector: 'regor-outdated-users-history-chart',
   template: `
      @if (hasData()) {
         <div
            [chart]="chart()"
            class="oubh-chart"
            role="img"
            aria-label="Felhasználói adatok visszatöltésének korábbi futásai"
         ></div>
      } @else if (series()) {
         <p class="oubh-empty">Még nincs korábbi futás.</p>
      }
   `,
   styleUrl: './outdated-users-history-chart.component.scss',
   imports: [ChartModule],
})
export class OutdatedUsersHistoryChartComponent {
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
      const labelStyle = { color: mainColor, fontSize: '12px' };

      // Every series shares the snapshot x values, so the first series with points is enough for tooltips.
      const snapshots = new Map<number, OutdatedUsersSnapshotPoint>(
         (series.find((entry) => entry.data.length > 0)?.data ?? []).map((point) => [point.x, point]),
      );

      return new Chart({
         time: {
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
         },
         chart: {
            backgroundColor: 'transparent',
            animation: false,
            spacing: [8, 8, 8, 4],
            style: { fontFamily: FONT_FAMILY },
            zooming: { type: 'x', pinchType: 'x' },
         },
         title: { text: '' },
         legend: {
            align: 'left',
            itemDistance: 16,
            symbolRadius: 6,
            itemStyle: { font: `600 0.8rem ${FONT_FAMILY}`, color: mainColor },
            itemHoverStyle: { color: mainColor },
            itemHiddenStyle: { color: mainColor, opacity: 0.35 },
         },
         xAxis: {
            type: 'datetime',
            lineColor: 'transparent',
            tickLength: 0,
            gridLineWidth: 0,
            crosshair: { width: 1, color: 'rgba(128, 128, 128, 0.45)', dashStyle: 'ShortDot' },
            labels: {
               style: labelStyle,
               formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                  return axisDateFormat.format(new Date(Number(this.value)));
               },
            },
         },
         yAxis: [
            {
               title: { text: undefined },
               min: 0,
               tickLength: 0,
               lineWidth: 0,
               gridLineColor: 'rgba(128, 128, 128, 0.16)',
               gridLineDashStyle: 'Dash',
               labels: {
                  style: labelStyle,
                  formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                     return countFormat.format(Number(this.value));
                  },
               },
            },
            // Progress is a percentage, so it gets its own fixed 0–100 scale instead of sharing the user counts.
            {
               title: { text: undefined },
               min: 0,
               max: 100,
               opposite: true,
               tickLength: 0,
               lineWidth: 0,
               gridLineWidth: 0,
               labels: {
                  style: labelStyle,
                  formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                     return `${this.value}%`;
                  },
               },
            },
         ],
         tooltip: {
            shared: true,
            useHTML: true,
            padding: 0,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: 'rgba(128, 128, 128, 0.25)',
            backgroundColor: colors.backgroundColor,
            shadow: { color: 'rgba(0, 0, 0, 0.25)', offsetY: 4, width: 16, opacity: 0.15 },
            formatter(this: Highcharts.Point) {
               return renderTooltip(this, snapshots, mainColor);
            },
         },
         plotOptions: {
            series: {
               animation: false,
               lineWidth: 2,
               marker: { enabled: true, radius: 3, states: { hover: { enabled: true, radius: 5 } } },
               states: { inactive: { opacity: 0.65 } },
            },
         },
         series: series.map(
            (entry): Highcharts.SeriesSplineOptions => ({
               type: 'spline',
               name: entry.name,
               yAxis: entry.name === PROGRESS_SERIES_NAME ? 1 : 0,
               color: seriesColor(entry.name, mainColor),
               dashStyle: entry.name === PROGRESS_SERIES_NAME ? 'ShortDash' : undefined,
               data: entry.data.map((point) => ({ x: point.x, y: point.y })),
            }),
         ),
         credits: { enabled: false },
      });
   }
}
