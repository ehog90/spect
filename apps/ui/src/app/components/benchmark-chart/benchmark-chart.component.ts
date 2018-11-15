import {Component, Input, OnChanges, SimpleChanges} from '@angular/core';
import {Chart} from "angular-highcharts";
import {DataPoint} from "highcharts";
import {IUserBenchmark} from "../../interfaces";

@Component({
  selector: 'regor-benchmark-chart',
  templateUrl: './benchmark-chart.component.html',
  styleUrls: ['./benchmark-chart.component.scss']
})
export class BenchmarkChartComponent implements OnChanges {

  @Input()
  public benchmarkHistory: IUserBenchmark[];

  public chart: Chart;


  public ngOnChanges(changes: SimpleChanges): void {
    this.chart = new Chart(
      <any>{
        time: {
          timezoneOffset: new Date().getTimezoneOffset(),
        },
        chart: {
          backgroundColor: '#343a40',
          animation: false,
          type: 'line',
        },
        title: {
          text: ''
        },
        yAxis: [
          {
            lineWidth: 1,
            gridLineColor: 'rgba(255,255,255,.3)',
            minorGridLineColor: 'rgba(255,255,255,.3)',
            minRange: .8,
            tickColor: '#ffc107',
            lineColor: '#ffc107',
            title: {
              text: 'Elfogadottság',
              style: {
                color: '#ffc107',
              }
            },
            labels: {
              style: {
                color: '#ffc107',
              }
            },
            plotBands: [
              {
                from: 3,
                to: 9999,
                color: '#28a745',
                label: {
                  text: 'Magas',
                  style: {
                    color: 'white'
                  }
                }
              },
              {
                from: 0.5,
                to: 3,
                color: '#007bff',
                label: {
                  text: 'Atlagos',
                  style: {
                    color: 'white'
                  }
                }
              },
              {
                from: -999,
                to: 0.5,
                color: '#dc3545',
                label: {
                  text: 'Troll',
                  style: {
                    color: 'white'
                  }
                }
              }
            ],
          },
          {
            lineWidth: 1,
            opposite: true,
            gridLineColor: 'rgba(255,255,255,.3)',
            minorGridLineColor: 'rgba(255,255,255,.3)',
            minRange: 100,
            tickColor: '#ffc107',
            lineColor: '#ffc107',
            title: {
              text: 'Upvote-ok',
              style: {
                color: '#ffc107',
              }
            },
            labels: {
              style: {
                color: '#ffc107',
              }
            },
          },
          {
            lineWidth: 1,
            opposite: true,
            gridLineColor: 'rgba(255,255,255,.3)',
            minorGridLineColor: 'rgba(255,255,255,.3)',
            minRange: 50,
            tickColor: '#ffc107',
            lineColor: '#ffc107',
            title: {
              text: 'Kommentek',
              style: {
                color: '#ffc107',
              }
            },
            labels: {
              style: {
                color: '#ffc107',
              }
            },
          }],
        xAxis: {
          tickColor: '#ffc107',
          lineColor: '#ffc107',
          minPadding: 0,
          maxPadding: 0,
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
          line: {
            lineWidth: 1.5,
          },
          series: {
            animation: false,
          }
        },
        credits: {
          enabled: false
        }
      }
    );
    const reputation = this.benchmarkHistory.map(x => [Date.parse(x.at as string), x.reputation] as DataPoint);
    const upvotes = this.benchmarkHistory.map(x => [Date.parse(x.at as string), x.likes] as DataPoint);
    const posts = this.benchmarkHistory.map(x => [Date.parse(x.at as string), x.posts] as DataPoint);
    this.chart.addSeries({
      name: "Elfogadottság",
      color: '#f3f3f3',
      yAxis: 0,
      data: reputation
    });
    this.chart.addSeries({
      name: "Upvote-ok",
      color: '#f3f3f3',
      dashStyle: 'shortdot',
      yAxis: 1,
      data: upvotes
    });
    this.chart.addSeries({
      name: "Kommentek",
      color: '#f3f3f3',
      dashStyle: 'longdash',
      yAxis: 2,
      data: posts
    });
  }
}

