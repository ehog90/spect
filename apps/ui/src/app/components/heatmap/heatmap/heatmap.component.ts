import {main} from "@angular/compiler-cli/src/main";
import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild
} from '@angular/core';
import {easeBackInOut, select, BaseType, Selection} from "d3";
import {find, flatMap, random, range, uniq, zipObject} from 'lodash';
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
  @Input()
  public userId: string;
  @Input()
  public fromUserProfile = true;
  @Input()
  public activity: IUserActivity;
  @Input()
  public displayHourAxis = true;
  @Input()
  public displayDateAxis = true;
  @Input()
  public displayCounts = true;
  @Input()
  public fixedColorScale = false;
  @Input()
  public showGridLines = true;
  @Input()
  public animations = true;
  @Input()
  public displayControls = true;
  @Input()
  public animationDuration = 100;
  @Input()
  public maxValue = 120;
  @Input()
  public gridBlockSize = 16;
  @Input()
  public extraPadding = 1;

  @Output()
  public heatmapEntryClick = new EventEmitter<IHeatMapEntryResult>();
  @ViewChild('heatmap')
  public heatmap!: ElementRef;
  public hueMap: any;
  public activeForums: IWatchedForum[] = [];
  public streamMonitor = createMonitor();
  public userActivity?: IUserActivity;

  private hourAxisSize: number;
  private dateAxisSize: number;
  private gridAreaHeightWithoutAxisHeight: number;
  private gridAreaWidthWithoutAxisHeight: number;
  private fullGridWidth: number;
  private fullGridHeight: number;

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
        this.setGridConstraints(activity.dailyActivity);
        this.activeForums = this.userActivity.activeForums.map(x => find(forums, y => y.disqusID === x.forumId)).filter(x => !!x);
        if (this.userActivity.allComments) {
          this.hueMap = this.generateHueMap(this.userActivity.dailyActivity);
          this.drawHeatmap();
        }
      });
  }

  private setGridConstraints(dailyActivity: IUserDailyActivity[]) {
    this.hourAxisSize = this.displayDateAxis ? this.gridBlockSize * 1.5 : 0;
    this.dateAxisSize = this.displayHourAxis ? this.gridBlockSize * 1.8 : 0;
    this.gridAreaHeightWithoutAxisHeight = this.gridBlockSize * 24;
    this.gridAreaWidthWithoutAxisHeight = this.gridBlockSize * dailyActivity.length;
    this.fullGridWidth = this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize;
    this.fullGridHeight = this.gridAreaHeightWithoutAxisHeight + this.dateAxisSize;
  }

  private generateHueMap(userDailyActivity: IUserDailyActivity[]): any {
    const uniqValues =
      uniq(flatMap(userDailyActivity.map(x => x.hourlyComments))).sort((a, b) => a - b).splice(1);
    let logarithicValues = uniqValues.map(x => x === 1 ? 0.5 : Math.log2(x));
    const max = this.fixedColorScale ? Math.log2(this.maxValue) : logarithicValues[logarithicValues.length - 1];
    if (this.fixedColorScale) {
      logarithicValues = logarithicValues.map(x => x > max ? max : x);
    }
    const colorValues = logarithicValues.map(x => {
      let colorRange = max - logarithicValues[0];
      colorRange = colorRange === 0 ? 1 : colorRange;
      const currentValue = x - logarithicValues[0];
      return 210 - Math.round(currentValue / colorRange * 210);
    });
    return zipObject(uniqValues, colorValues);
  }

  private drawAxes(mainCanvas: Selection<BaseType, any, HTMLElement, any>) {
    // Date axis header
    mainCanvas
      .append('rect')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', this.gridAreaWidthWithoutAxisHeight)
      .attr('height', this.dateAxisSize)
      .attr('class', 'axis');

    if (this.displayDateAxis) {
      // Months
      mainCanvas.selectAll('svg')
        .data(this.userActivity.dailyActivity)
        .enter()
        .append('text')
        .attr('x', (value, index) => {
          return 2 + this.hourAxisSize + (this.gridBlockSize * index);
        })
        .attr('y', 13)
        .text((value: IUserDailyActivity) => {
          const month = new Date(value.date).getMonth() + 1;
          return month < 10 ? '0' + month : month;
        })
        .attr('class', 'axis-text');

      // Days
      mainCanvas.selectAll('svg')
        .data(this.userActivity.dailyActivity)
        .enter()
        .append('text')
        .attr('x', (value, index) => {
          return 2 + this.hourAxisSize + (this.gridBlockSize * index);
        })
        .attr('y', 26)
        .text((value: IUserDailyActivity) => {
          const month = new Date(value.date).getDate();
          return month < 10 ? '0' + month : month;
        })
        .attr('class', 'axis-text');
    }

    if (this.displayHourAxis) {
      // Hour axis header
      mainCanvas
        .append('rect')
        .attr('x', 0)
        .attr('y', this.dateAxisSize)
        .attr('width', this.hourAxisSize)
        .attr('height', this.gridAreaHeightWithoutAxisHeight)
        .attr('class', 'axis');

      // Hour access header text
      mainCanvas.selectAll('svg')
        .data(this.userActivity.dailyActivity[0].hourlyComments)
        .enter()
        .append('text')
        .attr('y', (value, index) => 12 + this.dateAxisSize + (this.gridBlockSize * index))
        .attr('x', (value, index) => index < 10 ? 3 : 1)
        .attr('width', this.hourAxisSize)
        .attr('height', this.gridBlockSize)
        .text((value, index) => index + 'h')
        .attr('class', 'axis-text');
    }
  }

  private drawGridLinesAndWorkdays(mainCanvas: Selection<BaseType, any, HTMLElement, any>) {
    // Business hours
    mainCanvas
      .append('rect')
      .attr('x', this.hourAxisSize)
      .attr('y', this.dateAxisSize + this.gridBlockSize * 8)
      .attr('width', (this.gridAreaWidthWithoutAxisHeight))
      .attr('height', this.gridBlockSize * 9)
      .attr('class', 'axis');


    if (this.showGridLines) {
      // Hour lines
      mainCanvas.selectAll('svg')
        .data(range(0, 24))
        .enter()
        .append('line')
        .attr('x1', 0)
        .attr('y1', (value) => this.dateAxisSize + this.gridBlockSize * value)
        .attr('x2', (this.gridAreaWidthWithoutAxisHeight) + this.hourAxisSize)
        .attr('y2', (value) => this.dateAxisSize + this.gridBlockSize * value)
        .attr('class', (value) => value % 6 !== 0 ? 'grid-line' : 'grid-line primary');

      // Date lines
      mainCanvas.selectAll('svg')
        .data(range(0, this.userActivity.dailyActivity.length))
        .enter()
        .append('line')
        .attr('x1', (value) => this.hourAxisSize + (value * this.gridBlockSize))
        .attr('y1', 0)
        .attr('x2', (value) => this.hourAxisSize + (value * this.gridBlockSize))
        .attr('y2', this.gridAreaHeightWithoutAxisHeight + this.dateAxisSize)
        .attr('class', 'grid-line');

      // Bottom line
      mainCanvas
        .append('line')
        .attr('x1', 0)
        .attr('y1', this.dateAxisSize + this.gridAreaHeightWithoutAxisHeight)
        .attr('x2', this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize)
        .attr('y2', this.dateAxisSize + this.gridAreaHeightWithoutAxisHeight)
        .attr('class', 'border-line');

      // Top line beneath the date axis
      mainCanvas
        .append('line')
        .attr('x1', 0)
        .attr('y1', this.dateAxisSize)
        .attr('x2', this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize)
        .attr('y2', this.dateAxisSize)
        .attr('class', 'border-line');

      // End line
      mainCanvas
        .append('line')
        .attr('x1', this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize)
        .attr('y1', 0)
        .attr('x2', this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize)
        .attr('y2', this.dateAxisSize + this.gridAreaHeightWithoutAxisHeight)
        .attr('class', 'border-line');

      // Line next to hour axis
      mainCanvas
        .append('line')
        .attr('x1', this.hourAxisSize)
        .attr('y1', 0)
        .attr('x2', this.hourAxisSize)
        .attr('y2', this.gridAreaHeightWithoutAxisHeight + this.dateAxisSize)
        .attr('class', 'border-line');
    }


    // Weekends
    mainCanvas.selectAll('svg')
      .data(this.mapWeekends(this.userActivity.dailyActivity))
      .enter()
      .append('rect')
      .attr('y', this.dateAxisSize)
      .attr('x', (value) => this.hourAxisSize + this.gridBlockSize * value.index)
      .attr('width', this.gridBlockSize)
      .attr('height', this.gridAreaHeightWithoutAxisHeight)
      .attr('pointer-events', 'none')
      .attr('class', 'weekend');
  }

  public drawHeatmap(forumId?: string) {
    const animation = easeBackInOut;
    const mainCanvas: Selection<BaseType, any, HTMLElement, any> = select(this.heatmap.nativeElement)
      .attr('width', this.fullGridWidth + this.extraPadding)
      .attr('height', this.fullGridHeight + this.extraPadding);

    mainCanvas.selectAll('*').remove();

    this.drawAxes(mainCanvas);
    this.drawGridLinesAndWorkdays(mainCanvas);

    // Daily groups
    const dailyGroups = mainCanvas.selectAll('svg')
      .data(this.userActivity.dailyActivity)
      .enter()
      .append('g')
      .attr('transform', (value, index) => `translate(${this.hourAxisSize + this.gridBlockSize * index},${this.dateAxisSize})`);

    const hourEntries = dailyGroups.selectAll('g')
      .data((x: IUserDailyActivity) => this.mapDataToHeatmap(x, forumId))
      .enter()
      .append('rect')
      .attr('width', this.gridBlockSize)
      .attr('height', this.gridBlockSize)
      .attr('x', (value) => !this.animations ? 0 : random(200, -200))
      .attr('y', (value) => !this.animations ? (this.gridBlockSize * value.index) : 0)
      .style('opacity', (value) => !this.animations ? (!value.entry ? 0.5 : 1) : 0)
      .attr('fill', (value) => this.colorCalc(value.entry))
      .on('click', (value) => this.getCommentsForHour(value))
      .attr('class', (value) =>
        !value.entry ? 'empty-entry' : 'entry'
      );


    if (this.animations) {
      hourEntries.transition()
        .ease(animation)
        .duration(this.animationDuration)
        .attr('x', (value) => 0)
        .attr('y', (value) => (this.gridBlockSize * value.index))
        .style('opacity', (value) => !value.entry ? 0.5 : 1)
        .duration((value) => 100 + value.entry * this.animationDuration);
    }

    if (this.displayCounts) {
      const textHourEntries = dailyGroups.selectAll('g')
        .data((x: IUserDailyActivity) => this.mapDataToHeatmap(x, forumId))
        .enter()
        .append('text')
        .attr('class', 'hour-label')
        .attr('y', (value) => !this.animations ? (12 + this.gridBlockSize * value.index) : 0)
        .style('opacity', !this.animations ? 1 : 0)
        .attr('x', (value) =>
          value.entry < 10 ? 4 : 2
        )
        .attr('pointer-events', 'none')
        .text((value) => {
          return !value.entry ? '' : value.entry;
        });

      if (this.animations) {
        textHourEntries.transition()
          .ease(animation)
          .duration(this.animationDuration)
          .attr('y', (value) => 12 + this.gridBlockSize * value.index)
          .attr('pointer-events', 'none')
          .style('opacity', 1)
          .duration((value) => 100 + value.entry * this.animationDuration);
      }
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
