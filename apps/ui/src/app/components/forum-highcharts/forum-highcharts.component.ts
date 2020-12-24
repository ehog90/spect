import { Component, Input, OnInit } from '@angular/core';
import { IWatchedForum, IWatchRuleAndStat } from '@app/interfaces';
import { ChartType } from '@app/types';
import { ThemeService } from '@services/theme.service';
import { Chart } from 'highcharts';

@Component({
   selector: 'regor-forum-highcharts',
   templateUrl: './forum-highcharts.component.html',
   styleUrls: ['./forum-highcharts.component.scss'],
})
export class ForumHighchartsComponent implements OnInit {
   // #region Properties (2)

   public chart: Chart;
   public type: ChartType = ChartType.Line;

   @Input()
   public forumData: { [key: string]: IWatchedForum } = {};
   @Input()
   public statistics: IWatchRuleAndStat;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(private themeService: ThemeService) {}

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public createChart() {
      this.chart = new Chart({
         time: {
            timezoneOffset: new Date().getTimezoneOffset(),
         },
         chart: {
            backgroundColor: 'transparent',
            animation: false,
            type: this.type,
         },
         title: {
            text: '',
         },
         yAxis: {
            title: {
               text: 'Komment / perc (a mozgóátlag szerint)',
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
         xAxis: [
            {
               type: 'datetime',
               lineColor: 'transparent',
               id: 'comments',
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
            style: {
               color: this.themeService.colors.chartMain,
               font: 'bold 12px "taro", sans-serif',
            },
         },

         legend: {
            itemStyle: {
               font: '10pt "taro", sans-serif',
               color: this.themeService.colors.chartMain,
            },
            itemHoverStyle: {
               color: this.themeService.colors.chartMain,
            },
         },
         tooltip: {
            enabled: false,
         },
         plotOptions: {
            area: {
               stacking: 'normal',
               lineWidth: 0.5,
            },
            line: {
               lineWidth: 1.2,
            },
            series: {
               animation: false,
               events: {
                  hide: (e) => this.toggleForum(e, false),
                  show: (e) => this.toggleForum(e, true),
               },
            },
         },
         credits: {
            enabled: false,
         },
      });
   }

   public ngOnInit(): void {
      this.createChart();
   }

   // #endregion Public Methods (2)

   // #region Private Methods (1)

   private toggleForum(e: Event, enable: boolean) {}

   // #endregion Private Methods (1)
}
