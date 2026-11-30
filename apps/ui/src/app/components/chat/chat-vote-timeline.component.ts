import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { baseAreaChartOptions, renderTooltipCard } from '@app/helpers/area-chart.helper';
import type { AngularChartOptions } from '@app/types/chart.type';
import type { VoteBucket } from '@app/types/chat.type';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';

const PRIMARY_COLOR_FALLBACK = '#ff9d00';
/** Green and red mid-tones that read on both themes; direction is also told by position and ▲ / ▼. */
export const VOTE_UP_COLOR = '#2fb67c';
export const VOTE_DOWN_COLOR = '#e5484d';
const HOUR_MS = 60 * 60 * 1000;

const hourFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric' });
const hourTitleFormat = new Intl.DateTimeFormat('hu-HU', {
   month: 'long',
   day: 'numeric',
   hour: '2-digit',
   minute: '2-digit',
});
const dayTitleFormat = new Intl.DateTimeFormat('hu-HU', { month: 'long', day: 'numeric', weekday: 'long' });
const countFormat = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

/**
 * The timeline of a `userVotes` block: one column per bucket of comment post time, upvotes above the axis and
 * downvotes below it. Bucket starts are UTC; the axis and the tooltip show them in the viewer's time zone.
 */
@Component({
   selector: 'regor-chat-vote-timeline',
   template: `<div [chart]="chart()" class="cvt-chart" role="img" [attr.aria-label]="label()"></div>`,
   styles: `
      :host {
         display: block;
         min-width: 0;
      }

      // Fixed height so the answer does not jump when the chart draws.
      .cvt-chart {
         height: 11rem;
      }
   `,
   imports: [ChartModule],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatVoteTimelineComponent {
   private readonly themeService = inject(ThemeService);

   public readonly timeline = input.required<VoteBucket[]>();
   public readonly bucketHours = input.required<1 | 24>();
   public readonly showUp = input(true);
   public readonly showDown = input(true);

   // Colours are read from CSS variables, so a theme change rebuilds the chart.
   private readonly themeTick = signal(0);

   public readonly label = computed(
      () => `Szavazatok ${this.bucketHours() === 1 ? 'óránként' : 'naponta'}, a kommentek írási ideje szerint`,
   );

   public readonly chart = computed(() => {
      this.themeTick();
      return this.createChart(this.timeline(), this.bucketHours(), this.showUp(), this.showDown());
   });

   constructor() {
      this.themeService.themeChanged
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.themeTick.update((tick) => tick + 1));
   }

   private createChart(timeline: VoteBucket[], bucketHours: 1 | 24, showUp: boolean, showDown: boolean): Chart {
      const colors = this.themeService.colors;
      const primary = getComputedStyle(document.documentElement).getPropertyValue('--bs-primary').trim();
      const mainColor = primary || PRIMARY_COLOR_FALLBACK;
      const labelStyle = { color: mainColor, fontSize: '10px', opacity: 0.75 };
      const base = baseAreaChartOptions(mainColor, colors.backgroundColor);
      const range = bucketHours * HOUR_MS;
      const hourly = bucketHours === 1;

      const points = timeline.map((bucket) => ({
         x: Date.parse(bucket.start),
         up: bucket.upvotes,
         down: bucket.downvotes,
      }));
      const byX = new Map(points.map((point) => [point.x, point]));

      const series: Highcharts.SeriesColumnOptions[] = [];
      if (showUp) {
         series.push({
            type: 'column',
            id: 'up',
            name: '▲ Upvote',
            color: VOTE_UP_COLOR,
            borderRadius: { radius: 3, where: 'end' },
            data: points.map((point) => [point.x, point.up]),
         });
      }
      if (showDown) {
         // Negative values put the downvotes below the axis; labels and tooltip show them as positive.
         series.push({
            type: 'column',
            id: 'down',
            name: '▼ Downvote',
            color: VOTE_DOWN_COLOR,
            borderRadius: { radius: 3, where: 'end' },
            data: points.map((point) => [point.x, point.down === 0 ? 0 : -point.down]),
         });
      }

      return new Chart({
         ...base,
         chart: { ...base.chart, type: 'column', zooming: {}, spacing: [6, 4, 4, 0] },
         legend: { ...base.legend, enabled: series.length > 1, margin: 4, padding: 2 },
         xAxis: {
            ...(base.xAxis as Highcharts.XAxisOptions),
            minPadding: 0,
            maxPadding: 0,
            crosshair: { color: 'rgba(128, 128, 128, 0.12)' },
            labels: {
               style: labelStyle,
               formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                  const time = new Date(Number(this.value));
                  return hourly ? hourFormat.format(time) : dayFormat.format(time);
               },
            },
         },
         yAxis: {
            title: { text: undefined },
            allowDecimals: false,
            tickLength: 0,
            lineWidth: 0,
            gridLineColor: 'rgba(128, 128, 128, 0.12)',
            plotLines: [{ value: 0, width: 1, color: 'rgba(128, 128, 128, 0.45)', zIndex: 3 }],
            labels: {
               style: labelStyle,
               formatter(this: Highcharts.AxisLabelsFormatterContextObject) {
                  return countFormat.format(Math.abs(Number(this.value)));
               },
            },
         },
         tooltip: {
            ...base.tooltip,
            shared: true,
            formatter(this: Highcharts.Point) {
               const point = byX.get(this.x);
               const start = new Date(this.x);
               const title = hourly
                  ? `${hourTitleFormat.format(start)} – ${hourFormat.format(new Date(this.x + HOUR_MS))}`
                  : dayTitleFormat.format(start);
               const rows = [
                  showUp ? { color: VOTE_UP_COLOR, label: '▲ Upvote', value: countFormat.format(point?.up ?? 0) } : null,
                  showDown
                     ? { color: VOTE_DOWN_COLOR, label: '▼ Downvote', value: countFormat.format(point?.down ?? 0) }
                     : null,
               ].filter((row) => row !== null);
               return renderTooltipCard(title, rows, mainColor);
            },
         },
         plotOptions: {
            ...base.plotOptions,
            column: {
               stacking: 'normal',
               pointRange: range,
               pointPadding: 0.06,
               groupPadding: 0,
               borderWidth: 0,
               minPointLength: 0,
            },
         },
         credits: { enabled: false },
         series,
      } as AngularChartOptions);
   }
}
