import {Component, Input, OnChanges} from '@angular/core';
import {Chart} from 'angular-highcharts';
import {DataPoint} from 'highcharts';
import {chunk, find, head, reduce, sortBy} from 'lodash';
import {LocalStorage} from 'ngx-webstorage';
import {forkJoin, Subject} from 'rxjs';
import {debounceTime, first, map} from 'rxjs/operators';
import {IWatchedForum, IWatchRule} from '../../interfaces';
import {BackendService, LocalPersistenceService} from '../../services';

@Component({
  selector: 'regor-stat-chart',
  templateUrl: './stat-chart.component.html',
  styleUrls: ['./stat-chart.component.scss']
})
export class StatChartComponent implements OnChanges {

  @LocalStorage()
  public static resolution;
  public static resolutionChanged = new Subject<number>();
  public static dataLoaded = new Subject<IWatchRule>();
  public watchRule: IWatchRule | null = null;
  public isBusy = false;

  @Input() public allStats = true;
  @Input() public slug = '';
  public title: string;
  public statChart: Chart;
  private originalSeries = [];

  constructor(private backendService: BackendService, private persistenceService: LocalPersistenceService) {
    if (!StatChartComponent.resolution) {
      StatChartComponent.resolution = 30;
    }
    StatChartComponent.resolutionChanged
      .pipe(debounceTime(100), map(value => Number(value)))
      .subscribe(value => {
        this.displaySeries(value !== 1, value, false);
        StatChartComponent.resolution = value;
      });
  }

  public ngOnChanges() {
    this.originalSeries = [];
    this.isBusy = true;
    const statEndpointToCall = this.allStats
      ? this.backendService.getForumOverallStatistics()
      : this.backendService.getForumStatistics(this.slug);

    forkJoin(statEndpointToCall, this.backendService.getAllWatchedForums())
      .subscribe(([statData, forumData]) => {
        const chartData = {};
        forumData.forEach(watchedForum => {
          chartData[watchedForum.disqusID] = [];
        });
        StatChartComponent.dataLoaded.next(statData.watchRule);
        this.watchRule = statData.watchRule;
        if (this.watchRule) {
          this.title = this.watchRule.name;
        }
        this.statChart = new Chart(
          <any>{
            time: {
              timezoneOffset: new Date().getTimezoneOffset(),
            },
            chart: {
              backgroundColor: '#343a40',
              animation: false,
              // type: 'spline',
            },
            title: {
              text: ''
            },
            /*title: {
              text: this.allStats ? 'Összes komment tevékenység az elmúlt 24 órában' : `${this.title} az elmúlt 24 órában`,
              style: {
                color: '#ffc107',
                font: 'bold 16px "Trebuchet MS", Verdana, sans-serif'
              }
            },*/
            yAxis: {
              title: {
                text: 'Komment / perc (a mozgóátlag szerint)',
                style: {
                  color: '#ffc107',
                }
              },
              labels: {
                style: {
                  color: '#ffc107',
                }
              }
            },
            xAxis: {
              type: 'datetime',
              title: {
                text: 'Idő',
                style: {
                  color: '#ffc107',
                }
              },
              labels: {
                style: {
                  color: '#ffc107',
                }
              }
            },
            subtitle: {
              style: {
                color: '#ffc107',
                font: 'bold 12px "Trebuchet MS", Verdana, sans-serif'
              }
            },

            legend: {
              itemStyle: {
                font: '9pt Trebuchet MS, Verdana, sans-serif',
                color: '#ffc107'
              },
              itemHoverStyle: {
                color: '#ffc107'
              }
            },
            plotOptions: {
              series: {
                animation: false,
                events: {
                  hide: (e) =>  {
                    const forum = find(forumData, f => f.name === e.target.name) as IWatchedForum;
                    this.persistenceService.addNewHiddenForum(forum);
                  },
                  show: (e) => {
                    const forum = find(forumData, f => f.name === e.target.name) as IWatchedForum;
                    this.persistenceService.removeHiddenforum(forum);
                  }
                },
              }
            },
            credits: {
              enabled: false
            }
          }
        );
        statData.statistics.forEach(rawData => {
          const time = Date.parse(rawData.time);
          forumData.forEach(watchedForum => {
            if (!rawData.entries[watchedForum.disqusID]) {
              chartData[watchedForum.disqusID].push([time, 0]);
            } else {
              chartData[watchedForum.disqusID].push([time, rawData.entries[watchedForum.disqusID]]);
            }
          });
        });
        Object.keys(chartData).forEach(key => {
          const watchedForumData = find(forumData, x => x.disqusID === key);
          if (watchedForumData) {
            this.originalSeries.push({
              key,
              name: watchedForumData ? watchedForumData.name : key,
              color: watchedForumData.visualData.backgroundColor,
              data: chartData[key]
            });
          }

        });
        this.isBusy = false;
        this.displaySeries(true, StatChartComponent.resolution, true);
      });
  }

  public displaySeries(isNormalized = false, chunkSize = 5, firstInitiated = false) {
    this.originalSeries = sortBy(this.originalSeries, ['name'], ['asc']);
    if (!firstInitiated) {
      this.originalSeries.forEach(() => {
        this.statChart.removeSerie(0);
      });
    }
    if (!isNormalized) {
      this.originalSeries.forEach(os => this.statChart.addSerie(os));
    } else {
      this.originalSeries.map(s => ({
        name: s.name,
        visible: !find(this.persistenceService.hiddenForums, hf => hf.name === s.name),
        color: s.color,
        data: chunk(s.data, chunkSize).map(x =>
          [head(x)[0], reduce(x, (sum, y) => (sum += y[1]), 0) / x.length] as DataPoint)
      })).forEach(os => this.statChart.addSerie(os));
    }
  }

}
