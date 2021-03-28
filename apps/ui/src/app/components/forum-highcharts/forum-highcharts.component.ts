import { Component, Input, OnChanges, OnInit } from '@angular/core';
import { WithDispose } from '@app/mixins/with-dispose';
import { ChartType } from '@app/types';
import { findFirst } from '@app/utils/array';
import { createMonitor, IStreamMonitor } from '@rx/stream-monitor';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { ThemeService } from '@services/theme.service';
import { Chart } from 'angular-highcharts';
import { from, toArray } from 'ix/iterable';
import { buffer, filter, map as iterableMap } from 'ix/iterable/operators';
import { take } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

import { IHighchartsForumData } from './../../interfaces';
import { ComponentChanges, isSoloChange } from './../../utils/component-change';

@Component({
   selector: 'regor-forum-highcharts',
   templateUrl: './forum-highcharts.component.html',
   styleUrls: ['./forum-highcharts.component.scss'],
})
export class ForumHighchartsComponent extends Mixin(WithDispose) implements OnInit, OnChanges {
   // #region Properties (5)

   public chart: Chart;
   @Input() public hours;
   @Input()
   public originalData: IHighchartsForumData[];
   @Input()
   public resolution = 30;
   @Input()
   public type: ChartType = ChartType.Line;
   @Input()
   public loading = false;

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor(private themeService: ThemeService, private persistenceService: LocalPersistenceService) {
      super();
   }

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public createChart() {
      this.chart = new Chart({
         lang: {
            loading: 'Grafikon töltése...',
         },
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
               font: 'bold 12px "system-ui", sans-serif',
            },
         },

         legend: {
            itemStyle: {
               font: '10pt "system-ui", sans-serif',
               color: this.themeService.colors.chartMain,
            },
            itemHoverStyle: {
               color: this.themeService.colors.chartMain,
            },
         },
         loading: {
            style: {
               backgroundColor: 'transparent',
               opacity: 1,
            },
            labelStyle: {
               fontSize: '14pt',
               fontFamily: '"system-ui", sans-serif',
               fontWeight: '200',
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
                  hide: (e) => this.toggleForum(e),
                  show: (e) => this.toggleForum(e),
               },
            },
         },
         credits: {
            enabled: false,
         },
      });
   }

   public ngOnChanges(changes: ComponentChanges<ForumHighchartsComponent>): void {
      const transformedData = this.transformData();
      if (changes.originalData) {
         this.displayAllSeries(transformedData);
      }
      if (isSoloChange(changes, 'resolution')) {
         this.displayAllSeries(transformedData);
         return;
      }
      if (isSoloChange(changes, 'type')) {
         this.createChart();
         this.displayAllSeries(transformedData);
         return;
      }
      if (changes.loading) {
         const loading = changes.loading.currentValue;
         this.chart?.ref$.subscribe((ref) => {
            loading ? ref.showLoading() : ref.hideLoading();
         });
      }
   }

   public ngOnInit(): void {
      this.createChart();
      this.chart?.ref$.subscribe((ref) => {
         this.loading ? ref.showLoading() : ref.hideLoading();
      });
      this.themeService.themeChanged.pipe(this.addAsDisposable()).subscribe((t) => {
         this.createChart();
         this.displayAllSeries(this.transformData());
      });
   }

   // #endregion Public Methods (3)

   // #region Private Methods (4)

   private displayAllSeries(series: IHighchartsForumData[]) {
      this.chart.ref$?.pipe(take(1)).subscribe((ref: any) => {
         for (let {} of series) {
            this.chart.removeSeries(0);
         }
         for (let serie of series) {
            this.setVisibilityOfSerie(serie);
            this.chart.addSeries(serie as any, true, false);
         }
      });
   }

   private transformData(): IHighchartsForumData[] {
      const resolution = Number(this.resolution);
      if (this.resolution == 1) {
         return this.originalData;
      }
      const newData = this.originalData.map((s) => ({
         ...s,
         visible: this.persistenceService.isForumDisabled(s.key),
         data: from(s.data)
            .pipe(
               buffer(resolution),
               filter((x) => x.length === resolution),
               iterableMap((x) => {
                  return [x?.[0]?.[0], x?.[0]?.[1] / x.length];
               })
            )
            .pipe(toArray),
      }));
      return newData;
   }

   private setVisibilityOfSerie(serie: IHighchartsForumData) {
      serie.visible = this.persistenceService.isForumDisabled(serie.key);
   }

   private toggleForum(e: Event) {
      const forumName = (e as any).target.name;
      const forumDataForChart = findFirst(this.originalData, (e) => e.name == forumName);
      this.persistenceService.toggleForum(forumDataForChart.key);
   }

   // #endregion Private Methods (4)
}
