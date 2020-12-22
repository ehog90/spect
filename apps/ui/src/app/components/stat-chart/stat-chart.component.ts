import { Component, HostListener, Input, OnChanges, OnInit, SimpleChanges } from '@angular/core';
import { IWatchedForum, IWatchRule, IWatchRuleAndStat } from '@app/interfaces';
import { WithDispose } from '@app/mixins/with-dispose';
import { ChartType } from '@app/types';
import { takeChars } from '@app/utils/text';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { LocalPersistenceService } from '@services/local-persistence.service';
import { ThemeService } from '@services/theme.service';
import { Chart } from 'angular-highcharts';
import { LocalStorage } from 'angular-web-storage';
import * as Color from 'color';
import { from, toArray } from 'ix/iterable';
import { buffer, map as iterableMap } from 'ix/iterable/operators';
import { reduce, sortBy } from 'lodash';
import { forkJoin, Subject, Subscription } from 'rxjs';
import { debounceTime, map, take } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

import { IThread } from './../../interfaces';
import { ThreadDataService } from './../../services/data/thread-data.service';

@Component({
   selector: 'regor-stat-chart',
   templateUrl: './stat-chart.component.html',
   styleUrls: ['./stat-chart.component.scss'],
})
export class StatChartComponent extends Mixin(WithDispose) implements OnInit, OnChanges {
   // #region Properties (18)

   private chartData = {};
   private dataLoadedSubscription: Subscription | null;
   private forumData: { [key: string]: IWatchedForum } = {};
   private originalSeries = [];
   private statData!: IWatchRuleAndStat;

   @Input() public allStats = true;
   public dataLoaded = new Subject<IWatchRule>();
   public resize = new Subject<number>();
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
   public threads: IThread[] = [];

   @HostListener('window:resize', ['$event'])
   onResize(event) {
      this.resize.next(event.target.innerWidth);
   }

   // #endregion Properties (18)

   // #region Constructors (1)

   constructor(
      private backendService: BackendService,
      private essentialDataService: EssentialDataService,
      private themeService: ThemeService,
      private persistenceService: LocalPersistenceService,
      private threadDataService: ThreadDataService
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
      this.resize.pipe(debounceTime(100), this.addAsDisposable()).subscribe((size) => {
         this.statChart.ref$.pipe(take(1)).subscribe((ref: any) => {
            if (size < 1000) {
               for (let thread of this.threads) {
                  ref.xAxis[0].removePlotLine(thread.threadId);
               }
            } else {
               this.displayAxisLines();
            }
         });
      });
      this.resize.next(window.innerWidth);
   }
   ngOnInit(): void {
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

   // #endregion Constructors (1)

   // #region Public Methods (2)

   public displaySeries(isNormalized = false, chunkSize = 5, firstInitiated = false) {
      this.originalSeries = sortBy(this.originalSeries, ['name'], ['asc']);
      this.originalSeries.forEach(() => {
         this.statChart.removeSeries(0);
      });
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
         this.threadDataService.getLastThreads(this.hours, 10),
      ])
         .pipe(monitor(this.streamMonitor), this.addAsDisposable())
         .subscribe(([statData, essentialData, threads]) => {
            this.statData = statData;
            this.forumData = {};
            for (let watchedForum of essentialData.watchedForums) {
               this.forumData[watchedForum.disqusID] = watchedForum;
            }
            this.threads = threads;
            this.drawChart();
         });
   }

   // #endregion Public Methods (2)

   // #region Private Methods (1)

   private toggleForum(e: Event, enable: boolean) {
      const forum = this.getForumByName((e as any).target.name);
      if (enable) {
         this.persistenceService.removeHiddenforum(forum);
      } else {
         this.persistenceService.addNewHiddenForum(forum);
      }
   }

   private getForumByName(name: string) {
      for (let key in this.forumData) {
         if (this.forumData[key].name === name) {
            return this.forumData[key];
         }
      }
      return null;
   }

   private displayAxisLines() {
      this.statChart.ref$.pipe(take(1)).subscribe((ref) => {
         for (let thread of this.threads) {
            const color = this.forumData[thread.forumId].visualData.backgroundColor;
            const darkerColor = new Color(color).darken(0.1).hex();
            const line = {
               type: 'line',
               width: 2,
               id: thread.threadId,
               color,
               value: new Date(thread.created),
               zIndex: 999,
               label: {
                  rotation: 45,
                  text: takeChars(thread.cleanTitle, 60),
                  style: {
                     color: darkerColor,
                     fontSize: '7pt',
                     font: '11px "taro", sans-serif',
                     fontWeight: '200',
                     backgroundColor: 'red',
                     display: 'none',
                     cursor: 'pointer',
                  },
               },
               events: {
                  mouseover: function (e) {
                     this.label.element.style.display = 'block';
                  },
                  mouseout: function (e) {
                     this.label.element.style.display = 'none';
                  },
               },
            };
            ref.xAxis[0].addPlotLine(line as any);
         }
      });
   }

   private drawChart() {
      this.originalSeries = [];
      this.chartData = {};
      for (let watchedForumId in this.forumData) {
         this.chartData[watchedForumId] = [];
      }
      this.dataLoaded.next(this.statData.watchRule);
      this.watchRule = this.statData.watchRule;
      if (this.watchRule) {
         this.title = this.watchRule.name;
      }

      this.statData.statistics.forEach((rawData) => {
         const time = Date.parse(rawData.time);
         for (let watchedForumId in this.forumData) {
            if (!rawData.entries[watchedForumId]) {
               this.chartData[watchedForumId].push([time, 0]);
            } else {
               this.chartData[watchedForumId].push([time, rawData.entries[watchedForumId]]);
            }
         }
      });
      for (let key in this.chartData) {
         const darkenColor = new Color(this.forumData[key]?.visualData.backgroundColor).darken(0.2).hex();
         if (this.forumData[key]) {
            this.originalSeries.push({
               key,
               name: this.forumData[key]?.name ?? key,
               color: darkenColor,
               data: this.chartData[key],
            });
         }
      }
      this.displaySeries(true, this.resolution, true);
   }

   // #endregion Private Methods (1)
}
