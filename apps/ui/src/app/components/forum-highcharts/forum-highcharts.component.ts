import {
   ChangeDetectionStrategy,
   ChangeDetectorRef,
   Component,
   OnInit,
   computed,
   effect,
   inject,
   input,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChartType } from '@app/types';
import { ThemeService } from '@services/theme.service';
import { Chart, ChartModule } from 'angular-highcharts';
import * as Highcharts from 'highcharts';
import { take } from 'rxjs/operators';

import { IHighchartsForumData } from './../../interfaces';
import { Store } from '@ngxs/store';
import { ChartState } from '@app/store/chart/chart.state';
import { ToggleForumDisabled } from '@app/store/chart/chart.actions';

@Component({
   selector: 'regor-forum-highcharts',
   template: `
      <div class="chart-wrapper" [attr.aria-busy]="loading()">
         <div [chart]="chart" class="chart-container" [class.is-loading]="loading()"></div>
         @if (loading()) {
            <div class="chart-loading" role="status" aria-live="polite">
               <div class="chart-skeleton" aria-hidden="true">
                  @for (bar of skeletonBars; track $index) {
                     <span [style.height.%]="bar"></span>
                  }
               </div>
               <div class="chart-loading-label">
                  <span class="chart-spinner" aria-hidden="true"></span>
                  Grafikon töltése...
               </div>
            </div>
         }
      </div>
   `,
   styleUrls: ['./forum-highcharts.component.scss'],
   imports: [ChartModule],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForumHighchartsComponent implements OnInit {
   private readonly themeService = inject(ThemeService);
   private readonly store = inject(Store);
   private readonly changeDetectorRef = inject(ChangeDetectorRef);
   private activeType: ChartType | null = null;

   // #region Properties (7)

   public chart: Chart;
   public readonly skeletonBars = [35, 55, 42, 68, 50, 78, 60, 85, 52, 70, 45, 62];
   public readonly hiddenForumIds = this.store.selectSignal(ChartState.getHiddenForumIds);
   public readonly hours = input<number>();
   public readonly loading = input(false);
   public readonly originalData = input<IHighchartsForumData[]>([]);
   public readonly resolution = input(30);
   public readonly type = input<ChartType>(ChartType.Line);

   private readonly chartSeries = computed(() =>
      this.transformData(this.originalData(), this.resolution(), new Set(this.hiddenForumIds())),
   );

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {
      effect(() => {
         const type = this.type();
         const series = this.chartSeries();
         if (!this.chart) {
            return;
         }
         if (type !== this.activeType) {
            this.createChart(type);
            this.activeType = type;
         }
         this.displayAllSeries(series);
      });

      this.themeService.themeChanged.pipe(takeUntilDestroyed()).subscribe(() => this.refreshChart());
   }

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public createChart(type: ChartType = this.type()) {
      this.chart = new Chart({
         time: {
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
         },
         chart: {
            backgroundColor: 'transparent',
            animation: false,
            type,
            spacing: [16, 12, 12, 8],
         },
         title: {
            text: '',
         },
         yAxis: {
            gridLineColor: 'rgba(128, 128, 128, 0.18)',
            lineWidth: 0,
            tickLength: 0,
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
               gridLineColor: 'rgba(128, 128, 128, 0.12)',
               tickLength: 0,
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
            align: 'center',
            itemDistance: 16,
            itemStyle: {
               font: '600 0.85rem "manrope", sans-serif',
               color: this.themeService.colors.chartMain,
            },
            itemHoverStyle: {
               color: this.themeService.colors.chartMain,
            },
         },
         tooltip: {
            enabled: true,
            shared: true,
            borderRadius: 6,
            shadow: false,
         },
         plotOptions: {
            area: {
               stacking: 'normal',
               lineWidth: 0.5,
               marker: {
                  enabled: false,
               },
            },
            line: {
               lineWidth: 1.2,
               marker: {
                  enabled: false,
               },
            },
            series: {
               animation: false,
               states: {
                  inactive: {
                     opacity: 0.65,
                  },
               },
            },
         },
         credits: {
            enabled: false,
         },
      });
      this.changeDetectorRef.markForCheck();
   }

   public ngOnInit(): void {
      const type = this.type();
      this.activeType = type;
      this.createChart(type);
      this.displayAllSeries(this.chartSeries());
   }

   // #endregion Public Methods (3)

   // #region Private Methods (4)

   private displayAllSeries(series: IHighchartsForumData[]): void {
      this.chart.ref$.pipe(take(1)).subscribe((ref) => {
         const chartSeries: Highcharts.SeriesOptionsType[] = series.map((serie) => ({
            id: serie.key,
            type: this.type(),
            name: serie.name,
            color: serie.color,
            visible: serie.visible,
            data: serie.data,
            events: {
               hide: () => this.toggleForum(serie.key),
               show: () => this.toggleForum(serie.key),
            },
         }));
         ref.update({ series: chartSeries }, false, true, false);
         ref.redraw(false);
      });
   }

   private toggleForum(forumId: string): void {
      this.store.dispatch(new ToggleForumDisabled(forumId));
   }

   private refreshChart(): void {
      const type = this.type();
      this.activeType = type;
      this.createChart(type);
      this.displayAllSeries(this.chartSeries());
   }

   private transformData(
      originalData: IHighchartsForumData[],
      resolutionValue: number,
      hiddenForumIds: Set<string>,
   ): IHighchartsForumData[] {
      const resolution = Number(resolutionValue);
      if (!Number.isInteger(resolution) || resolution < 1) {
         throw new RangeError('Chart resolution must be a positive integer.');
      }

      return originalData.map((serie) => {
         if (resolution === 1) {
            return { ...serie, visible: !hiddenForumIds.has(serie.key) };
         }

         const data: [number, number][] = [];
         for (let index = 0; index + resolution <= serie.data.length; index += resolution) {
            const point = serie.data[index];
            data.push([point[0], point[1] / resolution]);
         }

         return {
            ...serie,
            visible: !hiddenForumIds.has(serie.key),
            data,
         };
      });
   }

   // #endregion Private Methods (4)
}
