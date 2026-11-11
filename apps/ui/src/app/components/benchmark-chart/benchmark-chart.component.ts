import { Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { UserBenchmark } from '@app/types/user.type';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';

const PRIMARY_COLOR_FALLBACK = '#ff9d00';
const UPVOTES_COLOR = '#4dabf7';
const COMMENTS_COLOR = '#b197fc';

const REPUTATION_BANDS = [
   { from: -999, to: 0.5, color: '220, 53, 69', label: 'Troll' },
   { from: 0.5, to: 3, color: '77, 171, 247', label: 'Átlagos' },
   { from: 3, to: 9999, color: '40, 167, 69', label: 'Magas' },
];

const FONT_FAMILY = 'manrope, sans-serif';

const tooltipTimeFormat = new Intl.DateTimeFormat('hu-HU', {
   year: 'numeric',
   month: 'long',
   day: 'numeric',
   hour: '2-digit',
   minute: '2-digit',
});
const axisDateFormat = new Intl.DateTimeFormat('hu-HU', { year: '2-digit', month: 'short', day: 'numeric' });
const reputationFormat = new Intl.NumberFormat('hu-HU', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const countFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

type SeriesKey = 'reputation' | 'likes' | 'posts';

const SERIES_FORMAT: Record<SeriesKey, Intl.NumberFormat> = {
   reputation: reputationFormat,
   likes: countFormat,
   posts: countFormat,
};

function escapeHtml(value: string): string {
   return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
}

function renderTooltip(hovered: Highcharts.Point, textColor: string): string {
   const points = hovered.points ?? [hovered];
   const rows = points
      .filter((point) => point.y != null)
      .map((point) => {
         const format = SERIES_FORMAT[point.series.options.id as SeriesKey] ?? countFormat;
         return `<div style="display:flex;align-items:center;gap:8px;margin:4px 0">
   <span style="flex:none;width:8px;height:8px;border-radius:50%;background:${escapeHtml(String(point.color))}"></span>
   <span style="flex:1;min-width:0">${escapeHtml(point.series.name)}</span>
   <span style="font-variant-numeric:tabular-nums;font-weight:700">${format.format(point.y ?? 0)}</span>
</div>`;
      })
      .join('');

   return `<div style="min-width:180px;padding:10px 14px;color:${textColor};font:600 0.8rem ${FONT_FAMILY}">
   <div style="opacity:0.7;font-size:0.75rem;margin-bottom:6px">${tooltipTimeFormat.format(new Date(hovered.x))}</div>
   ${rows}
</div>`;
}

@Component({
   selector: 'regor-benchmark-chart',
   template: `<div
      [chart]="chart()"
      class="chart-container"
      role="img"
      aria-label="Elfogadottság, upvote-ok és kommentek alakulása az idő függvényében"
   ></div>`,
   styleUrl: './benchmark-chart.component.scss',
   imports: [ChartModule],
})
export class BenchmarkChartComponent {
   private readonly themeService = inject(ThemeService);
   private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

   public readonly benchmarkHistory = input<UserBenchmark[] | null | undefined>(undefined);
   /** Overrides the theme accent (e.g. an avatar palette); falls back to the inherited --bs-primary. */
   public readonly accent = input<string | null>(null);

   // Bumped on theme change: colours are read from CSS variables, so the chart has to be rebuilt.
   private readonly themeTick = signal(0);

   public readonly chart = computed(() => {
      this.themeTick();
      this.accent();
      return this.createChart(this.benchmarkHistory() ?? []);
   });

   constructor() {
      this.themeService.themeChanged
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.themeTick.update((tick) => tick + 1));
   }

   private createChart(history: UserBenchmark[]): Chart {
      const colors = this.themeService.colors;
      const inheritedPrimary = getComputedStyle(this.elementRef.nativeElement)
         .getPropertyValue('--bs-primary')
         .trim();
      const mainColor = this.accent() || inheritedPrimary || PRIMARY_COLOR_FALLBACK;
      const labelStyle = { color: mainColor, fontSize: '12px' };
      const points = history
         .map((entry) => ({ entry, time: Date.parse(entry.at as string) }))
         .filter(({ time }) => !Number.isNaN(time))
         .sort((a, b) => a.time - b.time);

      const toData = (pick: (entry: UserBenchmark) => number | undefined): Highcharts.PointOptionsObject[] =>
         points.map(({ entry, time }, index) => ({
            x: time,
            y: pick(entry) ?? null,
            // Highlight only the newest value; the rest of the line stays clean.
            marker: index === points.length - 1 ? { enabled: true, radius: 4 } : undefined,
         }));

      const lineSeries = (
         id: SeriesKey,
         name: string,
         yAxis: number,
         color: string,
         pick: (entry: UserBenchmark) => number | undefined,
         extra: Omit<Highcharts.SeriesSplineOptions, 'type'> = {},
      ): Highcharts.SeriesSplineOptions => ({
         type: 'spline',
         id,
         name,
         yAxis,
         color,
         data: toData(pick),
         ...extra,
      });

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
               minRange: 0.8,
               tickLength: 0,
               lineWidth: 0,
               gridLineColor: 'rgba(128, 128, 128, 0.16)',
               gridLineDashStyle: 'Dash',
               labels: {
                  style: labelStyle,
                  formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                     return reputationFormat.format(Number(this.value));
                  },
               },
               plotBands: REPUTATION_BANDS.map(({ from, to, color, label }) => ({
                  from,
                  to,
                  color: `rgba(${color}, 0.08)`,
                  label: {
                     text: label,
                     align: 'right',
                     x: -6,
                     y: 14,
                     style: { color: mainColor, opacity: 0.55, fontSize: '11px', fontWeight: '700' },
                  },
               })),
            },
            // Upvotes and comments only add shape and tooltip values; their own scales would just clutter the chart.
            { title: { text: undefined }, visible: false, minRange: 100 },
            { title: { text: undefined }, visible: false, minRange: 50 },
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
               return renderTooltip(this, mainColor);
            },
         },
         plotOptions: {
            series: {
               animation: false,
               lineWidth: 2,
               marker: { enabled: false, states: { hover: { enabled: true, radius: 3 } } },
               states: { inactive: { opacity: 0.65 } },
            },
         },
         series: [
            lineSeries('reputation', 'Elfogadottság', 0, mainColor, (entry) => entry.reputation, {
               lineWidth: 2.5,
               zIndex: 3,
            }),
            lineSeries('likes', 'Upvote-ok', 1, UPVOTES_COLOR, (entry) => entry.likes, { zIndex: 2 }),
            lineSeries('posts', 'Kommentek', 2, COMMENTS_COLOR, (entry) => entry.posts, {
               dashStyle: 'ShortDash',
               zIndex: 1,
            }),
         ],
         credits: { enabled: false },
      });
   }
}
