import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { IWatchedForum, IWatchRule, IWatchRuleAndStat } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { ChartType } from '@app/types';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { ThemeService } from '@services/theme.service';
import { Chart } from 'angular-highcharts';
import { LocalStorage } from 'angular-web-storage';
import { find, from, toArray } from 'ix/iterable';
import { buffer, map as iterableMap } from 'ix/iterable/operators';
import { reduce, sortBy } from 'lodash';
import { forkJoin, Subject, Subscription } from 'rxjs';
import { debounceTime, map } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

@Component({
   selector: 'regor-stat-chart',
   templateUrl: './stat-chart.component.html',
   styleUrls: ['./stat-chart.component.scss'],
})
export class StatChartComponent extends Mixin(WithDispose) implements OnChanges {
   // #region Properties (18)

   private chartData = {};
   private dataLoadedSubscription: Subscription | null;
   private forumData: IWatchedForum[] = [];
   private originalSeries = [];
   private statData!: IWatchRuleAndStat;

   @Input() public allStats = true;
   public dataLoaded = new Subject<IWatchRule>();
   public dirtyResolution: number;
   @Input() public hours;
   @LocalStorage()
   public resolution: number;
   public resolutionChanged = new Subject<number>();
   public resolutionInput = new Subject<number>();
   @Input() public slug = '';
   public statChart: Chart;
   public streamMonitor = createMonitor();
   public title: string;
   @Input() public type: ChartType = ChartType.Line;
   public watchRule: IWatchRule | null = null;

   // #endregion Properties (18)

   // #region Constructors (1)

   constructor(
      private backendService: BackendService,
      private essentialDataService: EssentialDataService,
      private themeService: ThemeService,
      private persistenceService: LocalPersistenceService
   ) {
      super();
      if (!this.resolution) {
         this.resolution = 30;
      }
      if (!persistenceService.chartHours) {
         persistenceService.chartHours = 24;
      }
      this.themeService.themeChanged.pipe(this.addAsDisposable()).subscribe((t) => {
         this.drawChart();
      }),
         this.resolutionChanged
            .pipe(
               debounceTime(100),
               map((value) => Number(value))
            )
            .subscribe((value) => {
               this.displaySeries(value !== 1, value, false);
               this.resolution = value;
            });
      this.resolutionInput.pipe(this.addAsDisposable()).subscribe((input) => {
         this.dirtyResolution = input;
      });
   }

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public displaySeries(isNormalized = false, chunkSize = 5, firstInitiated = false) {
      this.originalSeries = sortBy(this.originalSeries, ['name'], ['asc']);
      if (!firstInitiated) {
         this.originalSeries.forEach(() => {
            this.statChart.removeSeries(0);
         });
      }
      if (!isNormalized) {
         this.originalSeries.forEach((os) => this.statChart.addSeries(os, true, false));
      } else {
         this.originalSeries
            .map((s) => ({
               name: s.name,
               visible:
                  this.persistenceService?.hiddenForums?.filter((hf) => hf.name === s.name)?.length === 0 ??
                  true,
               color: s.color,
               data: from(s.data)
                  .pipe(
                     buffer(chunkSize),
                     iterableMap((x) => [x?.[0]?.[0], reduce(x, (sum, y) => (sum += y[1]), 0) / x.length])
                  )
                  .pipe(toArray),
            }))
            .forEach((os) => this.statChart.addSeries(os as any, true, false));
      }
   }

   public ngOnChanges(changes: SimpleChanges) {
      this.resolutionChanged.next(this.resolution);
      this.resolutionInput.next(this.resolution);
      const statEndpointToCall = this.allStats
         ? this.backendService.getForumOverallStatistics(this.hours)
         : this.backendService.getForumStatistics(this.slug, this.hours);

      if (Object.keys(changes).length === 1 && changes.type) {
         this.statChart.ref.options.chart.type = changes.type.currentValue;
         this.statChart.ref.redraw(false);
         this.statChart.ref.series.forEach((s) => s.update({} as any, true));
         return;
      }
      this.originalSeries = [];
      this.dataLoadedSubscription?.unsubscribe();
      this.dataLoadedSubscription = forkJoin([
         statEndpointToCall,
         this.essentialDataService.getEssentialData(),
      ])
         .pipe(monitor(this.streamMonitor), this.addAsDisposable())
         .subscribe(([statData, essentialData]) => {
            this.statData = statData;
            this.forumData = essentialData.watchedForums;
            this.drawChart();
         });
   }

   // #endregion Public Methods (2)

   // #region Private Methods (1)

   private drawChart() {
      this.originalSeries = [];
      this.chartData = {};
      this.forumData.forEach((watchedForum) => {
         this.chartData[watchedForum.disqusID] = [];
      });
      this.dataLoaded.next(this.statData.watchRule);
      this.watchRule = this.statData.watchRule;
      if (this.watchRule) {
         this.title = this.watchRule.name;
      }
      this.statData.statistics.forEach((rawData) => {
         const time = Date.parse(rawData.time);
         this.forumData.forEach((watchedForum) => {
            if (!rawData.entries[watchedForum.disqusID]) {
               this.chartData[watchedForum.disqusID].push([time, 0]);
            } else {
               this.chartData[watchedForum.disqusID].push([time, rawData.entries[watchedForum.disqusID]]);
            }
         });
      });
      this.statChart = new Chart({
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
         xAxis: {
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
            itemStyle: {
               font: '9pt Trebuchet MS, Verdana, sans-serif',
               color: this.themeService.colors.chartMain,
            },
            itemHoverStyle: {
               color: this.themeService.colors.chartMain,
            },
         },
         tooltip: {
            shared: true,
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
                  hide: (e) => {
                     const forum = find(this.forumData, (f) => f.name === e.target.name) as IWatchedForum;
                     this.persistenceService.addNewHiddenForum(forum);
                  },
                  show: (e) => {
                     const forum = find(this.forumData, (f) => f.name === e.target.name) as IWatchedForum;
                     this.persistenceService.removeHiddenforum(forum);
                  },
               },
            },
         },
         credits: {
            enabled: false,
         },
      } as any);
      Object.keys(this.chartData).forEach((key) => {
         const watchedForumData = find(this.forumData, (x) => x.disqusID === key && x.deactivated !== true);
         if (watchedForumData) {
            this.originalSeries.push({
               key,
               name: watchedForumData ? watchedForumData.name : key,
               color: watchedForumData.visualData.backgroundColor,
               data: this.chartData[key],
            });
         }
      });
      this.displaySeries(true, this.resolution, true);
   }

   // #endregion Private Methods (1)
}
