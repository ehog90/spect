import { Component, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
import { IUserBenchmark } from '@app/interfaces';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';

@Component({
   selector: 'regor-benchmark-chart',
   template: ` <div [chart]="chart" class="chart-container">ggg</div> `,
   styleUrls: ['./benchmark-chart.component.scss'],
   standalone: true,
   imports: [ChartModule],
})
@UntilDestroy()
export class BenchmarkChartComponent implements OnChanges {
   private themeService = inject(ThemeService);

   // #region Properties (2)

   @Input()
   public benchmarkHistory: IUserBenchmark[];

   public chart: Chart;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {
      this.themeService.themeChanged.pipe(untilDestroyed(this)).subscribe((t) => {
         this.drawChart();
      });
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public drawChart() {
      this.chart = new Chart({
         time: {
            timezoneOffset: new Date().getTimezoneOffset(),
         },
         chart: {
            backgroundColor: 'transparent',
            animation: false,
            type: 'line',
         },
         title: {
            text: '',
         },
         yAxis: [
            {
               lineWidth: 1,
               gridLineColor: 'rgba(255,255,255,.3)',
               minorGridLineColor: 'rgba(255,255,255,.3)',
               minRange: 0.8,
               tickColor: this.themeService.colors.chartMain,
               lineColor: this.themeService.colors.chartMain,
               title: {
                  text: 'Elfogadottság',
                  style: {
                     color: this.themeService.colors.chartMain,
                  },
               },
               labels: {
                  style: {
                     color: this.themeService.colors.chartMain,
                  },
               },
               plotBands: [
                  {
                     from: 3,
                     to: 9999,
                     color: '#28a745',
                     label: {
                        text: 'Magas',
                        style: {
                           color: 'white',
                        },
                     },
                  },
                  {
                     from: 0.5,
                     to: 3,
                     color: '#007bff',
                     label: {
                        text: 'Atlagos',
                        style: {
                           color: 'white',
                        },
                     },
                  },
                  {
                     from: -999,
                     to: 0.5,
                     color: '#dc3545',
                     label: {
                        text: 'Troll',
                        style: {
                           color: 'white',
                        },
                     },
                  },
               ],
            },
            {
               lineWidth: 1,
               opposite: true,
               gridLineColor: 'rgba(255,255,255,.3)',
               minorGridLineColor: 'rgba(255,255,255,.3)',
               minRange: 100,
               tickColor: this.themeService.colors.chartMain,
               lineColor: this.themeService.colors.chartMain,
               title: {
                  text: 'Upvote-ok',
                  style: {
                     color: this.themeService.colors.chartMain,
                  },
               },
               labels: {
                  style: {
                     color: this.themeService.colors.chartMain,
                  },
               },
            },
            {
               lineWidth: 1,
               opposite: true,
               gridLineColor: 'rgba(255,255,255,.3)',
               minorGridLineColor: 'rgba(255,255,255,.3)',
               minRange: 50,
               tickColor: this.themeService.colors.chartMain,
               lineColor: this.themeService.colors.chartMain,
               title: {
                  text: 'Kommentek',
                  style: {
                     color: this.themeService.colors.chartMain,
                  },
               },
               labels: {
                  style: {
                     color: this.themeService.colors.chartMain,
                  },
               },
            },
         ],
         xAxis: {
            tickColor: this.themeService.colors.chartMain,
            lineColor: this.themeService.colors.chartMain,
            minPadding: 0,
            maxPadding: 0,
            type: 'datetime',
            title: {
               text: 'Idő',
               style: {
                  color: this.themeService.colors.chartMain,
               },
            },
            labels: {
               style: {
                  color: this.themeService.colors.chartMain,
               },
            },
         },
         subtitle: {
            style: {
               color: this.themeService.colors.chartMain,
               font: 'bold 12px "Trebuchet MS", Verdana, sans-serif',
            },
         },

         legend: {
            backgroundColor: this.themeService.colors.chartLegendBg,
            itemStyle: {
               font: '9pt Trebuchet MS, Verdana, sans-serif',
               color: this.themeService.colors.chartLegendFg,
            },
            itemHoverStyle: {
               color: this.themeService.colors.chartLegendFg,
            },
         },
         plotOptions: {
            line: {
               lineWidth: 1.5,
            },
            series: {
               animation: false,
            },
         },
         credits: {
            enabled: false,
         },
      } as any);
      const reputation = this.benchmarkHistory.map((x) => [Date.parse(x.at as string), x.reputation] as any);
      const upvotes = this.benchmarkHistory.map((x) => [Date.parse(x.at as string), x.likes] as any);
      const posts = this.benchmarkHistory.map((x) => [Date.parse(x.at as string), x.posts] as any);
      this.chart.addSeries(
         {
            name: 'Elfogadottság',
            color: '#f3f3f3',
            type: 'line',
            yAxis: 0,
            data: reputation,
         },
         true,
         false,
      );
      this.chart.addSeries(
         {
            name: 'Upvote-ok',
            color: '#f3f3f3',
            type: 'line',
            dashStyle: 'ShortDot',
            yAxis: 1,
            data: upvotes,
         },
         true,
         false,
      );
      this.chart.addSeries(
         {
            name: 'Kommentek',
            color: '#f3f3f3',
            type: 'line',
            dashStyle: 'LongDash',
            yAxis: 2,
            data: posts,
         },
         true,
         false,
      );
   }

   public ngOnChanges(changes: SimpleChanges): void {
      if (Object.keys(changes).length === 1 && !!changes.benchmarkHistory) {
         this.drawChart();
      }
   }

   // #endregion Public Methods (2)
}
