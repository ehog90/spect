import { Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
   areaSeries,
   baseAreaChartOptions,
   formatTooltipTime,
   renderTooltipCard,
} from '@app/helpers/area-chart.helper';
import { AngularChartOptions } from '@app/types/chart.type';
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

const reputationFormat = new Intl.NumberFormat('hu-HU', {
   minimumFractionDigits: 3,
   maximumFractionDigits: 3,
});
const countFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

type SeriesKey = 'reputation' | 'likes' | 'posts';

const SERIES_FORMAT: Record<SeriesKey, Intl.NumberFormat> = {
   reputation: reputationFormat,
   likes: countFormat,
   posts: countFormat,
};

function renderTooltip(hovered: Highcharts.Point, textColor: string): string {
   const rows = (hovered.points ?? [hovered])
      .filter((point) => point.y != null)
      .map((point) => ({
         color: String(point.color),
         label: point.series.name,
         value: (SERIES_FORMAT[point.series.options.id as SeriesKey] ?? countFormat).format(point.y ?? 0),
      }));

   return renderTooltipCard(formatTooltipTime(hovered.x), rows, textColor);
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
      const labelStyle = { color: mainColor, fontSize: '11px', opacity: 0.75 };
      const points = history
         .map((entry) => ({ entry, time: Date.parse(entry.at as string) }))
         .filter(({ time }) => !Number.isNaN(time))
         .sort((a, b) => a.time - b.time);

      const toData = (pick: (entry: UserBenchmark) => number | undefined): Highcharts.PointOptionsObject[] =>
         points.map(({ entry, time }) => ({ x: time, y: pick(entry) ?? null }));

      const base = baseAreaChartOptions(mainColor, colors.backgroundColor, {
         // Upvotes and comments are shape-only context, so the reputation scale is the only one worth the room.
         yAxis: [{ labels: { style: { ...labelStyle, fontSize: '10px' } } }],
      });

      return new Chart({
         ...base,
         yAxis: [
            {
               title: { text: undefined },
               minRange: 0.8,
               tickLength: 0,
               lineWidth: 0,
               gridLineColor: 'rgba(128, 128, 128, 0.12)',
               labels: {
                  style: labelStyle,
                  formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                     return reputationFormat.format(Number(this.value));
                  },
               },
               plotBands: REPUTATION_BANDS.map(({ from, to, color, label }) => ({
                  from,
                  to,
                  color: `rgba(${color}, 0.06)`,
                  label: {
                     text: label,
                     align: 'right',
                     x: -6,
                     y: 14,
                     style: { color: mainColor, opacity: 0.5, fontSize: '10px', fontWeight: '700' },
                  },
               })),
            },
            // Upvotes and comments only add shape and tooltip values; their own scales would just clutter the chart.
            { title: { text: undefined }, visible: false, minRange: 100 },
            { title: { text: undefined }, visible: false, minRange: 50 },
         ],
         tooltip: {
            ...base.tooltip,
            formatter(this: Highcharts.Point) {
               return renderTooltip(this, mainColor);
            },
         },
         series: [
            areaSeries({
               id: 'reputation',
               name: 'Elfogadottság',
               yAxis: 0,
               color: mainColor,
               fillOpacity: 0.4,
               lineWidth: 2.5,
               zIndex: 3,
               data: toData((entry) => entry.reputation),
            }),
            areaSeries({
               id: 'likes',
               name: 'Upvote-ok',
               yAxis: 1,
               color: UPVOTES_COLOR,
               fillOpacity: 0.16,
               zIndex: 2,
               data: toData((entry) => entry.likes),
            }),
            areaSeries({
               id: 'posts',
               name: 'Kommentek',
               yAxis: 2,
               color: COMMENTS_COLOR,
               fillOpacity: 0.12,
               dashStyle: 'ShortDash',
               zIndex: 1,
               data: toData((entry) => entry.posts),
            }),
         ],
      } as AngularChartOptions);
   }
}
