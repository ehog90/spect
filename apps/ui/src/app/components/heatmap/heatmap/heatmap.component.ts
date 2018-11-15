import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild
} from '@angular/core';
import {easeBackInOut, select} from "d3";
import {find, flatMap, range, uniq, zipObject} from 'lodash';
import {forkJoin, of} from 'rxjs';
import {map} from "rxjs/operators";
import {IComment, IUserActivity, IUserDailyActivity, IWatchedForum} from '../../../interfaces';
import {createMonitor, monitor} from '../../../rx-extensions';
import {BackendService} from '../../../services/index';

export interface IHeatMapEntryResult {
  time: number;
  forumId?: string;
  comments: IComment[];
}

export interface IHeatMapEntry {
  entry: number;
  index: number;
  time: Date;
  forumId?: string;
}

export interface IDayData {
  dayOfWeek: number;
  index: number;
}

@Component({
  selector: 'regor-heatmap',
  templateUrl: './heatmap.component.html',
  styleUrls: ['./heatmap.component.scss']
})
export class HeatmapComponent implements AfterViewInit {
  private _gridCellSize = 16;
  private _padding = 10;

  @Input()
  public userId: string;
  @Input()
  public fromUserProfile = true;
  @Input()
  public activity: IUserActivity;
  @Output()
  public heatmapEntryClick = new EventEmitter<IHeatMapEntryResult>();
  @ViewChild('heatmap')
  public heatmap!: ElementRef;
  public hueMap: any;
  public activeForums: IWatchedForum[] = [];
  public streamMonitor = createMonitor();
  public userActivity?: IUserActivity;

  constructor(private backendService: BackendService) {
  }

  public ngAfterViewInit() {
    if (this.userId) {
      this.loadHeatmap();
    }
  }

  public colorCalc(commentCount: number): string {
    if (commentCount) {
      const hue = this.hueMap[commentCount];
      const saturation = 100;
      const lightness = 50;
      return `hsl(${hue},${saturation}%,${lightness}%)`;
    }
    return '';
  }

  public loadHeatmap() {
    let activitySource = this.fromUserProfile ?
      this.backendService.getUserData(this.userId, true, true, false).pipe(map(x => x.hourlyStatistics))
      : this.backendService.getUserActivityForHeatmap(this.userId);
    if (this.activity && this.fromUserProfile) {
      activitySource = of(this.activity);
    }
    forkJoin(
      activitySource,
      this.backendService.getAllWatchedForums()
    )
      .pipe(monitor(this.streamMonitor))
      .subscribe(([activity, forums]) => {
        this.userActivity = activity;
        this.activeForums = this.userActivity.activeForums.map(x => find(forums, y => y.disqusID === x.forumId)).filter(x => !!x);
        if (this.userActivity.allComments) {
          this.hueMap = this.generatHueMap(this.userActivity.dailyActivity);
          this.drawHeatmap();
        }
      });
  }

  private generatHueMap(userDailyActivity: IUserDailyActivity[]): any {
    const uniqValues =
      uniq(flatMap(userDailyActivity.map(x => x.hourlyComments))).sort((a, b) => a - b).splice(1);
    const logarithicValues = uniqValues.map(x => x === 1 ? 0.5 : Math.log2(x));
    const colorValues = logarithicValues.map(x => {
      let colorRange = logarithicValues[logarithicValues.length - 1] - logarithicValues[0];
      colorRange = colorRange === 0 ? 1 : colorRange;
      const currentValue = x - logarithicValues[0];
      return 210 - Math.round(currentValue / colorRange * 210);
    });
    return zipObject(uniqValues, colorValues);
  }

  public drawHeatmap(animDur = 100, forumId?: string) {
    const hourAxisSize = this._gridCellSize * 1.5;
    const dateAxisSize = this._gridCellSize * 1.8;

    const animation = easeBackInOut;

    const mainCanvas = select(this.heatmap.nativeElement)
      .attr('width', this._gridCellSize * this.userActivity.dailyActivity.length + hourAxisSize + 1)
      .attr('height', this._gridCellSize * 24 + dateAxisSize + 1);

    mainCanvas.selectAll('*').remove();

    mainCanvas
      .append('rect')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', hourAxisSize)
      .attr('height', dateAxisSize)
      .attr('class', 'axis');


    // Date axis header
    mainCanvas
      .append('rect')
      .attr('x', hourAxisSize)
      .attr('y', 0)
      .attr('width', this._gridCellSize * this.userActivity.dailyActivity.length)
      .attr('height', dateAxisSize)
      .attr('class', 'axis');

    const months = mainCanvas.selectAll('svg')
      .data(this.userActivity.dailyActivity)
      .enter()
      .append('text')
      .attr('x', (value, index) => {
        return 2 + hourAxisSize + (this._gridCellSize * index);
      })
      .attr('y', 13)
      .text((value: IUserDailyActivity) => {
        const month = new Date(value.date).getMonth() + 1;
        return month < 10 ? '0' + month : month;
      })
      .attr('class', 'axis-text');

    const days = mainCanvas.selectAll('svg')
      .data(this.userActivity.dailyActivity)
      .enter()
      .append('text')
      .attr('x', (value, index) => {
        return 2 + hourAxisSize + (this._gridCellSize * index);
      })
      .attr('y', 26)
      .text((value: IUserDailyActivity) => {
        const month = new Date(value.date).getDate();
        return month < 10 ? '0' + month : month;
      })
      .attr('class', 'axis-text');

    // Hour axis header
    mainCanvas
      .append('rect')
      .attr('x', 0)
      .attr('y', dateAxisSize)
      .attr('width', hourAxisSize)
      .attr('height', this._gridCellSize * 24)
      .attr('class', 'axis');

    const hourAxisHeaderText = mainCanvas.selectAll('svg')
      .data(this.userActivity.dailyActivity[0].hourlyComments)
      .enter()
      .append('text')
      .attr('y', (value, index) => 12 + dateAxisSize + (this._gridCellSize * index))
      .attr('x', (value, index) => index < 10 ? 3 : 1)
      .attr('width', hourAxisSize)
      .attr('height', this._gridCellSize)
      .text((value, index) => index + 'h')
      .attr('class', 'axis-text');

    // Business hours
    mainCanvas
      .append('rect')
      .attr('x', hourAxisSize)
      .attr('y', dateAxisSize + this._gridCellSize * 8)
      .attr('width', (this.userActivity.dailyActivity.length * this._gridCellSize))
      .attr('height', this._gridCellSize * 9)
      .attr('class', 'axis');

    // Hour lines
    mainCanvas.selectAll('svg')
      .data(range(0, 24))
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('y1', (value) => dateAxisSize + this._gridCellSize * value)
      .attr('x2', (this.userActivity.dailyActivity.length * this._gridCellSize) + hourAxisSize)
      .attr('y2', (value) => dateAxisSize + this._gridCellSize * value)
      .attr('class', (value) => value % 6 !== 0 ? 'grid-line' : 'grid-line primary');

    // Date lines
    mainCanvas.selectAll('svg')
      .data(range(0, this.userActivity.dailyActivity.length))
      .enter()
      .append('line')
      .attr('x1', (value) => hourAxisSize + (value * this._gridCellSize))
      .attr('y1', 0)
      .attr('x2', (value) => hourAxisSize + (value * this._gridCellSize))
      .attr('y2', (this.userActivity.dailyActivity.length * this._gridCellSize) + hourAxisSize)
      .attr('class', 'grid-line');

    // Bottom line
    mainCanvas
      .append('line')
      .attr('x1', 0)
      .attr('y1', dateAxisSize + this._gridCellSize * 24)
      .attr('x2', (this.userActivity.dailyActivity.length * this._gridCellSize) + hourAxisSize)
      .attr('y2', dateAxisSize + this._gridCellSize * 24)
      .attr('class', 'border-line');

    // Top line beneath the date axis
    mainCanvas
      .append('line')
      .attr('x1', 0)
      .attr('y1', dateAxisSize)
      .attr('x2', (this.userActivity.dailyActivity.length * dateAxisSize) + hourAxisSize)
      .attr('y2', dateAxisSize)
      .attr('class', 'border-line');

    // End line
    mainCanvas
      .append('line')
      .attr('x1', (this.userActivity.dailyActivity.length * this._gridCellSize) + hourAxisSize)
      .attr('y1', 0)
      .attr('x2', (this.userActivity.dailyActivity.length * this._gridCellSize) + hourAxisSize)
      .attr('y2', dateAxisSize + this._gridCellSize * 24)
      .attr('class', 'border-line');

    // Line next to hour axis
    mainCanvas
      .append('line')
      .attr('x1', hourAxisSize)
      .attr('y1', 0)
      .attr('x2', hourAxisSize)
      .attr('y2', (this._gridCellSize * 24) + dateAxisSize)
      .attr('class', 'border-line');


    const dailyGroups = mainCanvas.selectAll('svg')
      .data(this.userActivity.dailyActivity)
      .enter()
      .append('g')
      .attr('transform', (value, index) => `translate(${hourAxisSize + this._gridCellSize * index},${dateAxisSize})`);

    const weekdays = mainCanvas.selectAll('svg')
      .data(this.mapWeekends(this.userActivity.dailyActivity))
      .enter()
      .append('rect')
      .attr('y', dateAxisSize)
      .attr('x', (value) => hourAxisSize + this._gridCellSize * value.index)
      .attr('width', this._gridCellSize)
      .attr('height', this._gridCellSize * 24)
      .attr('pointer-events', 'none')
      .attr('class', 'weekend');

    const hourEntries = dailyGroups.selectAll('g')
      .data((x: IUserDailyActivity) => this.mapDataToHeatmap(x, forumId))
      .enter()
      .append('rect')
      .attr('width', this._gridCellSize)
      .attr('height', this._gridCellSize)
      .attr('x', 0)
      .attr('y', (value) => animDur === 0 ? (this._gridCellSize * value.index) : 0)
      .style('opacity', (value) => animDur === 0 ? (!value.entry ? 0.5 : 1) : 0)
      .attr('fill', (value) => this.colorCalc(value.entry))
      .on('click', (value) => this.getCommentsForHour(value))
      .attr('class', (value) =>
        !value.entry ? 'empty-entry' : 'entry'
      );


    if (animDur > 0) {
      hourEntries.transition()
        .ease(animation)
        .duration(animDur)
        .attr('y', (value) => (this._gridCellSize * value.index))
        .style('opacity', (value) => !value.entry ? 0.5 : 1)
        .duration((value) => 100 + value.entry * animDur);
    }


    const textHourEntries = dailyGroups.selectAll('g')
      .data((x: IUserDailyActivity) => this.mapDataToHeatmap(x, forumId))
      .enter()
      .append('text')
      .attr('class', 'hour-label')
      .attr('y', (value) => animDur === 0 ? (12 + this._gridCellSize * value.index) : 0)
      .style('opacity', animDur === 0 ? 1 : 0)
      .attr('x', (value) =>
        value.entry < 10 ? 4 : 2
      )
      .attr('pointer-events', 'none')
      .text((value) => {
        return !value.entry ? '' : value.entry;
      });

    if (animDur > 0) {
      textHourEntries.transition()
        .ease(animation)
        .duration(animDur)
        .attr('y', (value) => 12 + this._gridCellSize * value.index)
        .attr('pointer-events', 'none')
        .style('opacity', 1)
        .duration((value) => 100 + value.entry * animDur);
    }

  }

  private mapDataToHeatmap(data: IUserDailyActivity, forumId): IHeatMapEntry[] {
    const date = new Date(data.date);
    if (!forumId) {
      return data.hourlyComments
        .map((x, i) => ({entry: x, index: i, time: new Date(date).setHours(i)} as any))
        .filter(x => x.entry > 0);
    }
    return data.hourlyCommentsByForum
      .map(x => x[forumId] || 0)
      .map((x, i) => ({entry: x, index: i, time: new Date(date).setHours(i), forumId} as any))
      .filter(x => x.entry > 0);
  }

  private mapWeekends(activity: IUserDailyActivity[]): IDayData[] {
    return activity.map((x, index) => ({dayOfWeek: x.dayOfWeek, index: index})).filter(x => !(x.dayOfWeek === 6 || x.dayOfWeek === 0));
  }

  private getCommentsForHour(value: any) {
    if (this.heatmapEntryClick.observers.length > 0) {
      this.heatmapEntryClick.emit(value);
    }
  }

}
