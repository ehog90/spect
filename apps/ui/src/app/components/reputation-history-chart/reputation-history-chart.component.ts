import {Component, Input, OnChanges, SimpleChanges} from '@angular/core';
import {Chart} from "angular-highcharts";
import {IReputation} from "../../interfaces";
import {DataPoint} from "highcharts";

@Component({
  selector: 'regor-reputation-history-chart',
  templateUrl: './reputation-history-chart.component.html',
  styleUrls: ['./reputation-history-chart.component.scss']
})
export class ReputationHistoryChartComponent implements OnChanges {

  @Input()
  public reputationHistory: IReputation[];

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
        yAxis: {
          minRange: 1,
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
              from: 2,
              to: 9999,
              color: '#033801',
              label: {
                text: 'Magas',
                style: {
                  color: 'white'
                }
              }
            },
            {
              from: 1,
              to: 2,
              color: '#00494c',
              label: {
                text: 'Atlagos',
                style: {
                  color: 'white'
                }
              }
            },
            {
              from: -999,
              to: 1,
              color: '#4c0003',
              label: {
                text: 'Troll',
                style: {
                  color: 'white'
                }
              }
            }
          ],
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
          enabled: false,
        },
        plotOptions: {
          line: {
            lineWidth: 1.2,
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
    const serieData = this.reputationHistory.map(x => [Date.parse(x.at as string), x.value] as DataPoint);
    this.chart.addSerie({
      name: "Elfogadottság",
      color: '#FF9900',
      data: serieData
    });
  }
}

