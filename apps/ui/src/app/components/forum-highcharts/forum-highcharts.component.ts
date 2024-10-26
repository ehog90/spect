import { Component, Input, OnChanges, OnInit, inject } from '@angular/core';
import { ChartType } from '@app/types';
import { findFirst } from '@app/utils/array';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';
import chunk from 'lodash/chunk';
import { take } from 'rxjs/operators';

import { IHighchartsForumData } from './../../interfaces';
import { ComponentChanges, isSoloChange } from './../../utils/component-change';
import { Store } from '@ngxs/store';
import { ChartState } from '@app/store/chart/chart.state';
import { ToggleForumDisabled } from '@app/store/chart/chart.actions';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';

@Component({
   selector: 'regor-forum-highcharts',
   template: ` <div [chart]="chart" class="chart-container"></div> `,
   styleUrls: ['./forum-highcharts.component.scss'],
   standalone: true,
   imports: [ChartModule],
})
@UntilDestroy()
export class ForumHighchartsComponent implements OnInit, OnChanges {
   private readonly themeService = inject(ThemeService);
   private readonly store = inject(Store);

   // #region Properties (7)

   public chart: Chart;
   public hiddenForumIds = this.store.selectSignal(ChartState.getHiddenForumIds);
   @Input() public hours;
   @Input()
   public loading = false;
   @Input()
   public originalData: IHighchartsForumData[];
   @Input()
   public resolution = 30;
   @Input()
   public type: ChartType = ChartType.Line;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {}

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
               font: 'bold 12px "manrope", sans-serif',
            },
         },

         legend: {
            itemStyle: {
               font: '10pt "manrope", sans-serif',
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
               fontFamily: '"manrope", sans-serif',
               fontWeight: '200',
            },
         },
         tooltip: {
            enabled: true,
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
            if (loading) {
               ref.showLoading();
            } else {
               ref.hideLoading();
            }
         });
      }
   }

   public ngOnInit(): void {
      this.createChart();
      this.chart?.ref$.subscribe((ref) => {
         if (this.loading) {
            ref.showLoading();
         } else {
            ref.hideLoading();
         }
      });

      this.themeService.themeChanged.pipe(untilDestroyed(this)).subscribe((t) => {
         this.createChart();
         this.displayAllSeries(this.transformData());
      });
   }

   // #endregion Public Methods (3)

   // #region Private Methods (4)

   private displayAllSeries(series: IHighchartsForumData[]) {
      this.chart.ref$?.pipe(take(1)).subscribe((ref: any) => {
         const disabledForumIds = this.store.selectSnapshot(ChartState.getHiddenForumIds);
         for (let {} of series) {
            this.chart.removeSeries(0);
         }
         for (const serie of series) {
            this.setVisibilityOfSerie(serie, disabledForumIds);
            this.chart.addSeries(serie as any, true, false);
         }
      });
   }

   private setVisibilityOfSerie(serie: IHighchartsForumData, disabledForumIds: string[]) {
      serie.visible = !disabledForumIds.includes(serie.key);
   }

   private toggleForum(e: Event) {
      const forumName = (e as any).target.name;
      const forumDataForChart = findFirst(
         this.originalData,
         (highchartsForumData) => highchartsForumData.name === forumName,
      );
      this.store.dispatch(new ToggleForumDisabled(forumDataForChart.key));
   }

   private transformData(): IHighchartsForumData[] {
      const resolution = Number(this.resolution);
      const disabledForumIds = this.store.selectSnapshot(ChartState.getHiddenForumIds);
      if (this.resolution === 1) {
         return this.originalData;
      }
      const newData = this.originalData.map((s) => ({
         ...s,
         visible: !disabledForumIds.includes(s.key),
         data: chunk(s.data, resolution)
            .filter((x) => x.length === resolution)
            .map((x) => [x?.[0]?.[0], x?.[0]?.[1] / x.length]),
      }));
      return newData;
   }

   // #endregion Private Methods (4)
}
