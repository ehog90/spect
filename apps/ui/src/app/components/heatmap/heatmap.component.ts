import {AfterViewInit, Component, ElementRef, Input, OnInit, ViewChild} from '@angular/core';
import * as d3 from 'd3';
import {flatten, orderBy, uniq, find, zipObject} from 'lodash';
import {IUserActivity, IUserDailyActivity, IWatchedEntity} from '../../interfaces';
import {BackendService} from '../../services';
import {forkJoin} from 'rxjs';

@Component({
  selector: 'regor-heatmap',
  templateUrl: './heatmap.component.html',
  styleUrls: ['./heatmap.component.scss']
})
export class HeatmapComponent implements OnInit {
  private _gridCellSize = 16;
  private _padding = 10;
  public isBusy = false;
  public userActivity?: IUserActivity;
  @Input()
  public userId: string;
  @ViewChild('heatmap')
  public heatmap!: ElementRef;
  public colorMap: any;
  public activeForums: IWatchedEntity[] = [];

  constructor(private backendService: BackendService) {
  }

  public ngOnInit() {
    this.loadHeatmap(this.userId);
  }

  public colorCalc(commentCount: number): string {
    const red = 255;
    // const green = commentCount * Math.floor(255 / this.userActivity.maxCommentCount);
    const green = this.colorMap[commentCount] ? this.colorMap[commentCount] : 0;
    const blue = 0;
    return `rgb(${red},${green},${blue})`;
  }

  public loadHeatmap(userId: string) {
    this.isBusy = true;
    forkJoin(
      this.backendService.getUserActivityForHeatmap(userId), this.backendService.getWatchedForums()
    ).subscribe(([activity, forums]) => {
      this.isBusy = false;
      this.userActivity = activity;
      this.activeForums = this.userActivity.activeForums.map(x => find(forums, y => y.entityId === x.forumId)).filter(x => !!x);
      if (this.userActivity.allComments) {
        this.colorMap = this.generateColourMap(this.userActivity.userDailyActivity);
        this.drawHeatmap();
      }
    }, () => {
      this.isBusy = false;
    });
  }

  private generateColourMap(userDailyActivity: IUserDailyActivity[]): any {
    const uniqValues = orderBy(
      uniq(flatten(flatten(userDailyActivity).map(x => x.hourlyComments))), x => x).map(x => x).splice(1);
    const logarithicValues = uniqValues.map(x => x === 1 ? 0.5 : Math.log2(x));
    const colorValues = logarithicValues.map(x => {
      const range = logarithicValues[logarithicValues.length - 1] - logarithicValues[0];
      const currentValue = x - logarithicValues[0];
      return Math.round(currentValue / range * 255);
    });
    return zipObject(uniqValues, colorValues);
  }

  public drawHeatmap(animDur = 100, forumId?: string) {
    const hourAxisSize = this._gridCellSize * 1.5;
    const dateAxisSize = this._gridCellSize * 1.8;
    const mainCanvas = d3.select(this.heatmap.nativeElement)
      .attr('width', this._gridCellSize * this.userActivity.userDailyActivity.length + hourAxisSize)
      .attr('height', this._gridCellSize * 24 + dateAxisSize);

    mainCanvas.selectAll('*').remove();

    const dateAxisHeader = mainCanvas.selectAll('svg')
      .data(this.userActivity.userDailyActivity)
      .enter()
      .append('rect')
      .attr('x', (value, index) => hourAxisSize + (this._gridCellSize * index))
      .attr('width', this._gridCellSize)
      .attr('height', dateAxisSize)
      .attr('class', 'axis');

    const months = mainCanvas.selectAll('svg')
      .data(this.userActivity.userDailyActivity)
      .enter()
      .append('text')
      .attr('x', (value, index) => {
        return 2 + hourAxisSize + (this._gridCellSize * index);
      })
      .attr('y', 13)
      .text((value: IUserDailyActivity, index) => {
        const month = new Date(value.date).getMonth() + 1;
        return month < 10 ? '0' + month : month;
      })
      .attr('class', 'axis-text');

    const days = mainCanvas.selectAll('svg')
      .data(this.userActivity.userDailyActivity)
      .enter()
      .append('text')
      .attr('x', (value, index) => {
        return 2 + hourAxisSize + (this._gridCellSize * index);
      })
      .attr('y', 26)
      .text((value: IUserDailyActivity, index) => {
        const month = new Date(value.date).getDate();
        return month < 10 ? '0' + month : month;
      })
      .attr('class', 'axis-text');

    const hourAxisHeader = mainCanvas.selectAll('svg')
      .data(this.userActivity.userDailyActivity[0].hourlyComments)
      .enter()
      .append('rect')
      .attr('y', (value, index) => dateAxisSize + (this._gridCellSize * index))
      .attr('x', 0)
      .attr('width', hourAxisSize)
      .attr('height', this._gridCellSize)
      .attr('dx', '-.8em')
      .attr('dy', '.15em')
      .attr('class', 'axis');

    const hourAxisHeaderText = mainCanvas.selectAll('svg')
      .data(this.userActivity.userDailyActivity[0].hourlyComments)
      .enter()
      .append('text')
      .attr('y', (value, index) => 12 + dateAxisSize + (this._gridCellSize * index))
      .attr('x', (value) => value < 10 ? 3 : 1)
      .attr('width', hourAxisSize)
      .attr('height', this._gridCellSize)
      .text((value, index) => index + 'h')
      .attr('class', 'axis-text');

    const dailyGroups = mainCanvas.selectAll('svg')
      .data(this.userActivity.userDailyActivity)
      .enter()
      .append('g')
      .attr('transform', (value, index) => `translate(${hourAxisSize + this._gridCellSize * index},${dateAxisSize})`);

    const weekdays = mainCanvas.selectAll('svg')
      .data(this.userActivity.userDailyActivity)
      .enter()
      .append('rect')
      .attr('x', (value, index) => hourAxisSize + this._gridCellSize * index)
      .attr('width', this._gridCellSize)
      .attr('height', this._gridCellSize * 24 + dateAxisSize)
      .attr('class', (value: IUserDailyActivity, index) => value.dayOfWeek === 6 || value.dayOfWeek === 0 ? 'weekend' : 'weekday');

    const hourEntries = dailyGroups.selectAll('g')
      .data((x: IUserDailyActivity) => forumId ? x.hourlyCommentsByForum : x.hourlyComments)
      .enter()
      .append('rect')
      .attr('width', this._gridCellSize)
      .attr('height', this._gridCellSize)
      .attr('x', 0)
      .attr('y', (value, index) => animDur === 0 ? (this._gridCellSize * index) : 0)
      .style('opacity', (value, index) => animDur === 0 ? (!this.mapValue(value, forumId) ? 0.5 : 1) : 0)
      .attr('fill', (value, index) => this.colorCalc(this.mapValue(value, forumId)))
      .attr('class', (value, index) =>
        !this.mapValue(value, forumId) ? 'empty-entry' : 'entry'
      );


    if (animDur > 0) {
      hourEntries.transition()
        .ease(d3.easeExp, 5)
        .attr('y', (value, index) => (this._gridCellSize * index))
        .style('opacity', (value, index) => !this.mapValue(value, forumId) ? 0.5 : 1)
        .duration((value, index) => 100 + this.mapValue(value, forumId) * animDur);
    }


    const textHourEntries = dailyGroups.selectAll('g')
      .data((x: IUserDailyActivity) => forumId ? x.hourlyCommentsByForum : x.hourlyComments)
      .enter()
      .append('text')
      .attr('class', 'hour-label')
      .attr('y', (value, index) => animDur === 0 ? (12 + this._gridCellSize * index) : 0)
      .style('opacity', (value, index) => animDur === 0 ? 1 : 0)
      .attr('x', (value) =>
        this.mapValue(value, forumId) < 10 ? 4 : 2
      )
      .text((value) => {
        const mappedValue = this.mapValue(value, forumId);
        return !mappedValue ? '' : mappedValue;
      });

    if (animDur > 0) {
      textHourEntries.transition()
        .ease(d3.easeExp, 5)
        .attr('y', (value, index) => 12 + this._gridCellSize * index)
        .style('opacity', 1)
        .duration((value, index) => 100 + this.mapValue(value, forumId) * animDur);
    }

  }

  private mapValue(value: any, forumId?: string) {
    if (!forumId) {
      return value;
    }
    return value[forumId] || 0;
  }

}
