import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { baseAreaChartOptions, renderTooltipCard } from '@app/helpers/area-chart.helper';
import type { AngularChartOptions } from '@app/types/chart.type';
import type { VoteBalanceBucket, VoteBucket, VoteTimelineSeries } from '@app/types/vote.type';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';

const PRIMARY_COLOR_FALLBACK = '#ff9d00';
/** Green and red mid-tones that read on both themes; direction is also told by position and ▲ / ▼. */
export const VOTE_UP_COLOR = '#2fb67c';
export const VOTE_DOWN_COLOR = '#e5484d';
/** Received votes of a balance: the same hues, lighter, so they pair with the given ones. */
const VOTE_UP_SOFT_COLOR = 'rgba(47, 182, 124, 0.5)';
const VOTE_DOWN_SOFT_COLOR = 'rgba(229, 72, 77, 0.5)';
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

/** Series of a `userVotes` / `userVotesReceived` timeline: upvotes above the axis, downvotes below it. */
export function bucketSeries(
   timeline: VoteBucket[],
   showUp: boolean,
   showDown: boolean,
): VoteTimelineSeries[] {
   return [
      showUp
         ? {
              id: 'up',
              name: '▲ Upvote',
              color: VOTE_UP_COLOR,
              below: false,
              values: timeline.map((b) => b.upvotes),
           }
         : null,
      showDown
         ? {
              id: 'down',
              name: '▼ Downvote',
              color: VOTE_DOWN_COLOR,
              below: true,
              values: timeline.map((b) => b.downvotes),
           }
         : null,
   ].filter((series) => series !== null);
}

/** Series of a `userVoteBalances` timeline, mirrored: given votes above the axis, received ones below it. */
export function balanceSeries(
   timeline: VoteBalanceBucket[],
   showUp: boolean,
   showDown: boolean,
): VoteTimelineSeries[] {
   const series: VoteTimelineSeries[] = [];
   if (showUp) {
      series.push({
         id: 'given-up',
         name: 'Adott ▲',
         color: VOTE_UP_COLOR,
         below: false,
         values: timeline.map((b) => b.givenUpvotes),
      });
   }
   if (showDown) {
      series.push({
         id: 'given-down',
         name: 'Adott ▼',
         color: VOTE_DOWN_COLOR,
         below: false,
         values: timeline.map((b) => b.givenDownvotes),
      });
   }
   if (showUp) {
      series.push({
         id: 'received-up',
         name: 'Kapott ▲',
         color: VOTE_UP_SOFT_COLOR,
         below: true,
         values: timeline.map((b) => b.receivedUpvotes),
      });
   }
   if (showDown) {
      series.push({
         id: 'received-down',
         name: 'Kapott ▼',
         color: VOTE_DOWN_SOFT_COLOR,
         below: true,
         values: timeline.map((b) => b.receivedDownvotes),
      });
   }
   return series;
}

/**
 * The timeline of a chat vote card: one column per bucket of comment post time, each series stacked above or below
 * the axis (`bucketSeries`, `balanceSeries`). Bucket starts are UTC; the axis and the tooltip show them in the
 * viewer's time zone.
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

   /** Bucket starts, ISO 8601 UTC, oldest first. */
   public readonly starts = input.required<string[]>();
   /** One value per bucket in each series. */
   public readonly series = input.required<VoteTimelineSeries[]>();
   public readonly bucketHours = input.required<1 | 24>();

   // Colours are read from CSS variables, so a theme change rebuilds the chart.
   private readonly themeTick = signal(0);

   public readonly label = computed(
      () =>
         `Szavazatok ${this.bucketHours() === 1 ? 'óránként' : 'naponta'}, a kommentek írási ideje szerint: ` +
         this.series()
            .map((line) => `${line.name} ${line.values.reduce((sum, value) => sum + value, 0)}`)
            .join(', '),
   );

   public readonly chart = computed(() => {
      this.themeTick();
      return this.createChart(this.starts(), this.series(), this.bucketHours());
   });

   constructor() {
      this.themeService.themeChanged
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.themeTick.update((tick) => tick + 1));
   }

   private createChart(starts: string[], lines: VoteTimelineSeries[], bucketHours: 1 | 24): Chart {
      const colors = this.themeService.colors;
      const primary = getComputedStyle(document.documentElement).getPropertyValue('--bs-primary').trim();
      const mainColor = primary || PRIMARY_COLOR_FALLBACK;
      const labelStyle = { color: mainColor, fontSize: '10px', opacity: 0.75 };
      const base = baseAreaChartOptions(mainColor, colors.backgroundColor);
      const range = bucketHours * HOUR_MS;
      const hourly = bucketHours === 1;

      const xs = starts.map((start) => Date.parse(start));
      const indexOf = new Map(xs.map((x, index) => [x, index]));

      // Negative values put a series below the axis; labels and the tooltip show them as positive.
      const series: Highcharts.SeriesColumnOptions[] = lines.map((line) => ({
         type: 'column',
         id: line.id,
         name: line.name,
         color: line.color,
         borderRadius: { radius: 3, where: 'end' },
         data: xs.map((x, index) => {
            const value = line.values[index] ?? 0;
            return [x, line.below && value !== 0 ? -value : value];
         }),
      }));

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
               const index = indexOf.get(this.x) ?? -1;
               const start = new Date(this.x);
               const title = hourly
                  ? `${hourTitleFormat.format(start)} – ${hourFormat.format(new Date(this.x + HOUR_MS))}`
                  : dayTitleFormat.format(start);
               const rows = lines.map((line) => ({
                  color: line.color,
                  label: line.name,
                  value: countFormat.format(line.values[index] ?? 0),
               }));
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
