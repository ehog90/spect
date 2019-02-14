import { Component, Input, OnChanges, SimpleChanges } from "@angular/core";
import { Chart } from "angular-highcharts";
import { chunk, find, head, reduce, sortBy } from "lodash";
import { LocalStorage } from "ngx-webstorage";
import { forkJoin, Subject, Subscription } from "rxjs";
import { debounceTime, map } from "rxjs/operators";

import { ObservableComponent } from "../../components-base";
import { IWatchedForum, IWatchRule } from "../../interfaces";
import { maybe } from "../../maybe";
import { createMonitor, monitor } from "../../rx-extensions";
import { BackendService, LocalPersistenceService } from "../../services";
import { ChartType } from "../../types";

@Component({
  selector: "regor-stat-chart",
  templateUrl: "./stat-chart.component.html",
  styleUrls: ["./stat-chart.component.scss"]
})
export class StatChartComponent extends ObservableComponent
  implements OnChanges {
  @LocalStorage()
  public resolution: number;
  public resolutionChanged = new Subject<number>();
  public resolutionInput = new Subject<number>();
  public dirtyResolution: number;
  public dataLoaded = new Subject<IWatchRule>();
  public watchRule: IWatchRule | null = null;
  public streamMonitor = createMonitor();

  @Input() public allStats = true;
  @Input() public slug = "";
  @Input() public type: ChartType = ChartType.Line;
  @Input() public hours;
  public title: string;
  public statChart: Chart;
  private originalSeries = [];
  private dataLoadedSubscription: Subscription | null;

  constructor(
    private backendService: BackendService,
    private persistenceService: LocalPersistenceService
  ) {
    super();
    if (!this.resolution) {
      this.resolution = 30;
    }
    if (!persistenceService.chartHours) {
      persistenceService.chartHours = 24;
    }
    this.addSubscription(
      this.resolutionChanged
        .pipe(
          debounceTime(100),
          map((value) => Number(value))
        )
        .subscribe((value) => {
          this.displaySeries(value !== 1, value, false);
          this.resolution = value;
        })
    );
    this.addSubscription(
      this.resolutionInput.subscribe((input) => {
        this.dirtyResolution = input;
      })
    );
  }

  public ngOnChanges(changes: SimpleChanges) {
    this.resolutionChanged.next(this.resolution);
    this.resolutionInput.next(this.resolution);
    const statEndpointToCall = this.allStats
      ? this.backendService.getForumOverallStatistics(this.hours)
      : this.backendService.getForumStatistics(this.slug, this.hours);

    if (Object.keys(changes).length === 1 && changes["type"]) {
      this.statChart.ref.options.chart.type = changes["type"].currentValue;
      this.statChart.ref.redraw(false);
      this.statChart.ref.series.forEach((s) => s.update({} as any, true));
      return;
    }
    this.originalSeries = [];
    maybe(this.dataLoadedSubscription).do((x) => x.unsubscribe());
    this.dataLoadedSubscription = forkJoin(
      statEndpointToCall,
      this.backendService.getAllWatchedForums()
    )
      .pipe(monitor(this.streamMonitor))
      .subscribe(([statData, forumData]) => {
        const chartData = {};
        forumData.forEach((watchedForum) => {
          chartData[watchedForum.disqusID] = [];
        });
        this.dataLoaded.next(statData.watchRule);
        this.watchRule = statData.watchRule;
        if (this.watchRule) {
          this.title = this.watchRule.name;
        }
        this.statChart = new Chart(<any>{
          time: {
            timezoneOffset: new Date().getTimezoneOffset()
          },
          chart: {
            backgroundColor: "#343a40",
            animation: false,
            type: this.type
          },
          title: {
            text: ""
          },
          yAxis: {
            title: {
              text: "Komment / perc (a mozgóátlag szerint)",
              style: {
                color: "#ffc107"
              }
            },
            labels: {
              style: {
                color: "#ffc107"
              }
            }
          },
          xAxis: {
            type: "datetime",
            title: {
              text: "Idő",
              style: {
                color: "#ffc107"
              }
            },
            labels: {
              style: {
                color: "#ffc107"
              }
            }
          },
          subtitle: {
            style: {
              color: "#ffc107",
              font: 'bold 12px "Trebuchet MS", Verdana, sans-serif'
            }
          },

          legend: {
            itemStyle: {
              font: "9pt Trebuchet MS, Verdana, sans-serif",
              color: "#ffc107"
            },
            itemHoverStyle: {
              color: "#ffc107"
            }
          },
          tooltip: {
            shared: true
          },
          plotOptions: {
            area: {
              stacking: "normal",
              lineWidth: 0.5
            },
            line: {
              lineWidth: 1.2
            },
            series: {
              animation: false,
              events: {
                hide: (e) => {
                  const forum = find(
                    forumData,
                    (f) => f.name === e.target.name
                  ) as IWatchedForum;
                  this.persistenceService.addNewHiddenForum(forum);
                },
                show: (e) => {
                  const forum = find(
                    forumData,
                    (f) => f.name === e.target.name
                  ) as IWatchedForum;
                  this.persistenceService.removeHiddenforum(forum);
                }
              }
            }
          },
          credits: {
            enabled: false
          }
        });
        statData.statistics.forEach((rawData) => {
          const time = Date.parse(rawData.time);
          forumData.forEach((watchedForum) => {
            if (!rawData.entries[watchedForum.disqusID]) {
              chartData[watchedForum.disqusID].push([time, 0]);
            } else {
              chartData[watchedForum.disqusID].push([
                time,
                rawData.entries[watchedForum.disqusID]
              ]);
            }
          });
        });
        Object.keys(chartData).forEach((key) => {
          const watchedForumData = find(forumData, (x) => x.disqusID === key);
          if (watchedForumData) {
            this.originalSeries.push({
              key,
              name: watchedForumData ? watchedForumData.name : key,
              color: watchedForumData.visualData.backgroundColor,
              data: chartData[key]
            });
          }
        });
        this.displaySeries(true, this.resolution, true);
      });
  }

  public displaySeries(
    isNormalized = false,
    chunkSize = 5,
    firstInitiated = false
  ) {
    this.originalSeries = sortBy(this.originalSeries, ["name"], ["asc"]);
    if (!firstInitiated) {
      this.originalSeries.forEach(() => {
        this.statChart.removeSeries(0);
      });
    }
    if (!isNormalized) {
      this.originalSeries.forEach((os) =>
        this.statChart.addSeries(os, true, false)
      );
    } else {
      this.originalSeries
        .map((s) => ({
          name: s.name,
          visible: !find(
            this.persistenceService.hiddenForums,
            (hf) => hf.name === s.name
          ),
          color: s.color,
          data: chunk(s.data, chunkSize).map(
            (x) =>
              [
                head(x)[0],
                reduce(x, (sum, y) => (sum += y[1]), 0) / x.length
              ] as any
          )
        }))
        .forEach((os) => this.statChart.addSeries(os as any, true, false));
    }
  }
}
