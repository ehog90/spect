import {
   AfterViewInit,
   Component,
   ElementRef,
   EventEmitter,
   HostListener,
   Input,
   OnInit,
   Output,
   ViewChild,
   inject,
} from '@angular/core';
import { IUserActivity, IUserDailyActivity, IWatchedForum } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { BaseType, easeBackInOut, select, Selection } from 'd3';
import range from 'lodash/range';
import uniq from 'lodash/uniq';
import { forkJoin, of, Subject } from 'rxjs';
import { createMonitor, monitor } from 'rxjs-stream-monitor';
import { debounceTime, map } from 'rxjs/operators';
import { randomIntBetween } from '../../../helpers/number.helper';
import { zipToObject } from '../../../helpers/object.helper';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { format } from 'date-fns/format';
import { TooltipModule } from 'ngx-bootstrap/tooltip';
import { ForumColoringDirective } from '../../../directives/forum-coloring.directive';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';

export interface IHeatMapEntry {
   // #region Properties (5)

   entry: number;
   forumId?: string;
   index: number;
   time: Date;
   userId: string;

   // #endregion Properties (5)
}

export interface IDayData {
   // #region Properties (2)

   dayOfWeek: number;
   index: number;

   // #endregion Properties (2)
}

@UntilDestroy()
@Component({
   selector: 'regor-heatmap',
   template: `
      <div class="d-flex flex-column heatmap-holder">
         <div class="d-flex flex-column">
            <div #heatmapContainer [class.placeholder-animation]="streamMonitor.isActive">
               <div class="d-block">
                  <svg
                     class="d-block heatmap"
                     #heatmapSvg
                     [class.hidden]="!useSvg || !userActivity?.allComments"
                  ></svg>
               </div>
               @if (!useSvg) {
                  <div class="d-block">
                     <canvas
                        tooltip="Kattints az interaktív módhoz"
                        (click)="switchToSvg()"
                        class="d-block heatmap-canvas"
                        #heatmapCanvas
                     ></canvas>
                  </div>
               }
            </div>
         </div>
      </div>
      @if (displayControls && userActivity?.allComments) {
         <div class="text-primary mt-1 mb-1 mt-md-2 mb-md-2">
            <button class="btn btn-primary btn-sm me-3 mb-1" (click)="drawHeatmap(null)">Mindenhol</button>
            @for (forum of activeForums; track forum) {
               <button
                  class="btn btn-sm me-1 mb-1"
                  (click)="drawHeatmap(forum.disqusID)"
                  regorForumColoring
                  [bgColor]="forum.visualData.backgroundColor"
                  [fgColor]="forum.visualData.foregroundColor"
               >
                  <regor-forum-glyph [forumId]="forum.disqusID" [showFallback]="false"></regor-forum-glyph>
                  {{ forum.name }}
               </button>
            }
         </div>
      }
      @if (!streamMonitor.isActive && userActivity?.allComments === 0) {
         <div class="holder-empty text-primary">Nincs megjeleníthető adat.</div>
      }
   `,
   styleUrls: ['./heatmap.component.scss'],
   standalone: true,
   imports: [TooltipModule, ForumColoringDirective, ForumGlyphComponent],
})
export class HeatmapComponent implements AfterViewInit, OnInit {
   private backendService = inject(BackendService);
   private essentialDataService = inject(EssentialDataService);
   private userDataService = inject(UserDataService);

   // #region Properties (34)

   private dateAxisSize: number;
   private extraPaddingRight: number;
   private fullGridHeight: number;
   private fullGridWidth: number;
   private gridAreaHeightWithoutAxisHeight: number;
   private gridAreaWidthWithoutAxisHeight: number;
   private hourAxisSize: number;
   private zoomChanged = new Subject<any>();

   public activeForums: IWatchedForum[] = [];
   @Input()
   public activity: IUserActivity;
   @Input()
   public animationDuration = 100;
   @Input()
   public animations = true;
   public currentForum: string | null;
   public currentTile: IHeatMapEntry | null = null;
   @Input()
   public displayControls = true;
   @Input()
   public displayCounts = true;
   @Input()
   public displayDateAxis = true;
   @Input()
   public displayHourAxis = true;
   @Input()
   public extraPadding = 1;
   @Input()
   public fixedColorScale = false;
   @Input()
   public fromUserProfile = true;
   @Input()
   public gridBlockSize = 16;
   @ViewChild('heatmapCanvas', { static: true })
   public heatmapCanvas!: ElementRef;
   @ViewChild('heatmapContainer', { static: true })
   public heatmapContainer!: ElementRef;
   @Output()
   public heatmapEntryClick = new EventEmitter<IHeatMapEntry>();
   @ViewChild('heatmapSvg', { static: true })
   public heatmapSvg!: ElementRef;
   public hueMap: any;
   @Input()
   public maxValue = 120;
   @Input()
   public showGridLines = true;
   public streamMonitor = createMonitor();
   @Input()
   public useSvg = true;
   public userActivity: IUserActivity | null;
   @Input()
   public userId: string;
   @Input()
   public viewSwitchVisible = false;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (34)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   @HostListener('window:gestureend', ['$event'])
   public onGestureEnd(event) {
      this.zoomChanged.next(event);
   }

   @HostListener('window:resize', ['$event'])
   public onResize(event) {
      this.zoomChanged.next(event);
   }

   // #region Public Methods (10)

   public colorCalc(commentCount: number): string {
      if (commentCount) {
         const hue = this.hueMap[commentCount] ?? 0;
         const saturation = 100;
         const lightness = 50;
         return `hsl(${hue},${saturation}%,${lightness}%)`;
      }
      return '';
   }

   public drawHeatmap(forumId: string | null = null) {
      this.currentForum = forumId;
      if (this.useSvg) {
         this.drawHeatmapSvg(forumId);
      } else {
         this.drawHeatmapCanvas(forumId);
      }
   }

   public drawHeatmapCanvas(forumId: string | null) {
      const canvasContext: CanvasRenderingContext2D = select(this.heatmapCanvas.nativeElement)
         .node()
         .getContext('2d');
      const scale = window.devicePixelRatio || 1;
      const originalWidth = this.fullGridWidth + this.extraPadding;
      const originalHeight = this.fullGridHeight + this.extraPadding;
      canvasContext.canvas.width = originalWidth * scale;
      canvasContext.canvas.height = originalHeight * scale;
      canvasContext.scale(scale, scale);
      canvasContext.canvas.style.width = originalWidth + 'px';
      canvasContext.canvas.style.height = originalHeight + 'px';
      this.heatmapContainer.nativeElement.style.height = originalHeight + 'px';

      canvasContext.clearRect(0, 0, canvasContext.canvas.width, canvasContext.canvas.height);

      this.drawAxesCanvas(canvasContext);
      this.drawGridLinesAndWorkdaysCanvas(canvasContext);

      if (!this.userActivity) {
         return;
      }

      this.userActivity.dailyActivity.forEach((dayEntry, dayIndex) => {
         this.mapDataToHeatmap(dayEntry, forumId).forEach((value) => {
            canvasContext.fillStyle = this.colorCalc(value.entry);
            canvasContext.fillRect(
               this.hourAxisSize + dayIndex * this.gridBlockSize,
               this.dateAxisSize + value.index * this.gridBlockSize,
               this.gridBlockSize,
               this.gridBlockSize,
            );

            if (this.displayCounts) {
               canvasContext.fillStyle = '#000';
               const stringData = canvasContext.measureText(value.entry.toString());
               canvasContext.fillText(
                  value.entry.toString(),
                  this.hourAxisSize +
                     (dayIndex * this.gridBlockSize + (this.gridBlockSize / 2 - stringData.width / 2)),
                  this.dateAxisSize + value.index * this.gridBlockSize + (this.gridBlockSize - 3),
               );
            }
         });
      });
   }

   public drawHeatmapSvg(forumId: string | null) {
      if (!this.userActivity) {
         return;
      }
      const animation = easeBackInOut;
      const mainCanvas: any = select(this.heatmapSvg.nativeElement)
         .attr('width', this.fullGridWidth + this.extraPadding + this.extraPaddingRight)
         .attr('height', this.fullGridHeight + this.extraPadding);

      mainCanvas.selectAll('*').remove();
      this.drawAxes(mainCanvas);
      this.drawGridLinesAndWorkdays(mainCanvas);
      // Daily groups
      const dailyGroups = mainCanvas
         .selectAll('svg')
         .data(this.userActivity.dailyActivity)
         .enter()
         .append('g')
         .attr(
            'transform',
            (value, index) =>
               `translate(${this.hourAxisSize + this.gridBlockSize * index},${this.dateAxisSize})`,
         );

      const hourEntries = dailyGroups
         .selectAll('g')
         .data((x: IUserDailyActivity) => this.mapDataToHeatmap(x, forumId))
         .enter()
         .append('rect')
         .attr('width', this.gridBlockSize)
         .attr('height', this.gridBlockSize)
         .attr('x', (value) => (!this.animations ? 0 : randomIntBetween(200, -200)))
         .attr('y', (value) => (!this.animations ? this.gridBlockSize * value.index : 0))
         .style('opacity', (value) => (!this.animations ? (!value.entry ? 0.5 : 1) : 0))
         .attr('fill', (value) => this.colorCalc(value.entry))
         .on('click', (value) => this.clickOnTile(value))
         .on('mouseover', (value) => this.mouseOverTile(value))
         .on('mouseout', (_) => this.mouseOverTile(null))
         .attr('class', (value) => (!value.entry ? 'empty-entry' : 'entry'));

      if (this.animations) {
         hourEntries
            .transition()
            .ease(animation)
            .duration(this.animationDuration)
            .attr('x', (value) => 0)
            .attr('y', (value) => this.gridBlockSize * value.index)
            .style('opacity', (value) => (!value.entry ? 0.5 : 1))
            .duration((value) => 100 + value.entry * this.animationDuration);
      }

      if (this.displayCounts) {
         const textHourEntries = dailyGroups
            .selectAll('g')
            .data((x: IUserDailyActivity) => this.mapDataToHeatmap(x, forumId))
            .enter()
            .append('text')
            .attr('class', 'hour-label')
            .attr('y', (value) => (!this.animations ? 12 + this.gridBlockSize * value.index : 0))
            .style('opacity', !this.animations ? 1 : 0)
            .attr('x', (value) => (value.entry < 10 ? 4 : 2))
            .attr('pointer-events', 'none')
            .text((value) => (!value.entry ? '' : value.entry));

         if (this.animations) {
            textHourEntries
               .transition()
               .ease(animation)
               .duration(this.animationDuration)
               .attr('y', (value) => 12 + this.gridBlockSize * value.index)
               .attr('pointer-events', 'none')
               .style('opacity', 1)
               .duration((value) => 100 + value.entry * this.animationDuration);
         }
      }
   }

   public loadHeatmap() {
      let activitySource = this.fromUserProfile
         ? this.userDataService
              .getUserData(this.userId, true, true, false)
              .pipe(map((x) => x.hourlyStatistics))
         : this.backendService.getUserActivityForHeatmap(this.userId);
      if (this.activity && this.fromUserProfile) {
         activitySource = of(this.activity);
      }
      forkJoin([activitySource, this.essentialDataService.getWatchedForums()])
         .pipe(monitor(this.streamMonitor))
         .subscribe(([activity, watchedForums]) => {
            this.userActivity = activity;
            this.setGridConstraints();
            this.activeForums = this.userActivity.activeForums
               .map((x) => watchedForums.find((y) => y.disqusID === x.forumId) as IWatchedForum)
               .filter((x) => !!x);
            if (this.userActivity.allComments) {
               this.hueMap = this.generateHueMap(this.userActivity.dailyActivity);
               this.drawHeatmap();
            }
         });
   }

   public ngAfterViewInit() {
      if (this.userId) {
         this.loadHeatmap();
      }
   }

   public ngOnInit() {
      this.setGridFixedConstraints();
      this.zoomChanged.pipe(debounceTime(100), untilDestroyed(this)).subscribe((_) => {
         if (!this.useSvg) {
            this.drawHeatmapCanvas(this.currentForum);
         }
      });
   }

   public switchToSvg() {
      this.useSvg = true;
      this.drawHeatmap();
   }

   // #endregion Public Methods (10)

   // #region Private Methods (12)

   private clickOnTile(value: IHeatMapEntry) {
      if (this.heatmapEntryClick.observers.length > 0) {
         this.heatmapEntryClick.emit({ ...value, userId: this.userId });
      }
   }

   private drawAxes(mainCanvas: Selection<BaseType, any, HTMLElement, any>) {
      if (!this.userActivity) {
         return;
      }

      // Date axis header
      mainCanvas
         .append('rect')
         .attr('x', 0)
         .attr('y', 0)
         .attr('width', this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize + this.extraPaddingRight)
         .attr('height', this.dateAxisSize)
         .attr('class', 'axis');

      if (this.displayDateAxis) {
         // Alternating date backgrounds

         mainCanvas
            .selectAll('svg')
            .data(range(0, this.userActivity.dailyActivity.length))
            .enter()
            .append('polygon')
            .attr(
               'points',
               (value) =>
                  `${this.hourAxisSize + value * this.gridBlockSize + this.dateAxisSize},0 ${
                     this.hourAxisSize + (value + 1) * this.gridBlockSize + this.dateAxisSize
                  },0 ${this.hourAxisSize + (value + 1) * this.gridBlockSize},${this.dateAxisSize} ${
                     this.hourAxisSize + value * this.gridBlockSize
                  },${this.dateAxisSize}`,
            )
            .attr('x1', (value) => this.hourAxisSize + value * this.gridBlockSize + this.dateAxisSize)
            .attr('y1', 0)
            .attr('x2', (value) => this.hourAxisSize + value * this.gridBlockSize)
            .attr('y2', this.dateAxisSize)
            .attr('class', (_, index) =>
               index % 2 === 0 ? 'header-background alternate' : 'header-background',
            );

         // Date
         mainCanvas
            .selectAll('svg')
            .data(this.userActivity.dailyActivity)
            .enter()
            .append('text')
            .attr('x', (value, index) => 2 + this.hourAxisSize + this.gridBlockSize * index)
            .attr('y', 13)
            .attr(
               'transform',
               (_, index) =>
                  `translate(0, 13) rotate(-45 ${38 + this.hourAxisSize + this.gridBlockSize * index} 8)`,
            )
            .text((value: IUserDailyActivity) => format(new Date(value.date), 'yyyy.MM.dd'))
            .attr('class', (_, index) => (index % 2 === 0 ? 'axis-text alternate' : 'axis-text'));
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
         mainCanvas
            .selectAll('svg')
            .data(this.userActivity.dailyActivity[0].hourlyComments)
            .enter()
            .append('text')
            .attr('y', (_, index) => 12 + this.dateAxisSize + this.gridBlockSize * index)
            .attr('x', (_, index) => (index < 10 ? 3 : 1))
            .attr('width', this.hourAxisSize)
            .attr('height', this.gridBlockSize)
            .text((_, index) => index + 'h')
            .attr('class', 'axis-text');
      }
   }

   private drawAxesCanvas(context: CanvasRenderingContext2D) {
      if (!this.userActivity) {
         return;
      }
      context.fillStyle = '#191c1e';
      context.font = `12px 'titillium'`;
      // Date axis header
      context.fillRect(0, 0, this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize, this.dateAxisSize);
      if (this.displayDateAxis) {
      }

      if (this.displayHourAxis) {
         // Hour axis header
         context.fillStyle = '#191c1e';
         context.fillRect(0, this.dateAxisSize, this.hourAxisSize, this.gridAreaHeightWithoutAxisHeight);
         // Hour access header text

         context.fillStyle = '#76828d';
         this.userActivity.dailyActivity[0].hourlyComments.forEach((value, index) => {
            context.fillText(
               `${index}h`,
               index < 10 ? 3 : 1,
               12 + this.dateAxisSize + this.gridBlockSize * index,
            );
         });

         this.userActivity.dailyActivity.forEach((value, index) => {
            const month = new Date(value.date).getMonth() + 1;
            const day = new Date(value.date).getDate();
            context.fillText(
               month < 10 ? '0' + month : month.toString(),
               +this.hourAxisSize + this.gridBlockSize * index,
               13,
            );
            context.fillText(
               day < 10 ? '0' + day : day.toString(),
               +2 + this.hourAxisSize + this.gridBlockSize * index,
               26,
            );
         });
      }
   }

   private drawGridLinesAndWorkdays(mainCanvas: Selection<BaseType, any, HTMLElement, any>) {
      if (!this.userActivity) {
         return;
      }

      // Business hours
      mainCanvas
         .append('rect')
         .attr('x', this.hourAxisSize)
         .attr('y', this.dateAxisSize + this.gridBlockSize * 8)
         .attr('width', this.gridAreaWidthWithoutAxisHeight)
         .attr('height', this.gridBlockSize * 9)
         .attr('class', 'business-hours');

      // Weekends
      mainCanvas
         .selectAll('svg')
         .data(this.mapWeekends(this.userActivity.dailyActivity))
         .enter()
         .append('rect')
         .attr('y', this.dateAxisSize)
         .attr('x', (value) => this.hourAxisSize + this.gridBlockSize * value.index)
         .attr('width', this.gridBlockSize)
         .attr('height', this.gridAreaHeightWithoutAxisHeight)
         .attr('pointer-events', 'none')
         .attr('class', 'weekend');

      if (this.showGridLines) {
         // Hour lines
         mainCanvas
            .selectAll('svg')
            .data(range(0, 24))
            .enter()
            .append('line')
            .attr('x1', 0)
            .attr('y1', (value) => this.dateAxisSize + this.gridBlockSize * value)
            .attr('x2', this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize)
            .attr('y2', (value) => this.dateAxisSize + this.gridBlockSize * value)
            .attr('class', (value) => (value % 6 !== 0 ? 'grid-line' : 'grid-line primary'));

         // Date lines
         mainCanvas
            .selectAll('svg')
            .data(range(0, this.userActivity.dailyActivity.length))
            .enter()
            .append('line')
            .attr('x1', (value) => this.hourAxisSize + value * this.gridBlockSize)
            .attr('y1', this.dateAxisSize)
            .attr('x2', (value) => this.hourAxisSize + value * this.gridBlockSize)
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
            .attr('y1', this.dateAxisSize)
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
   }

   private drawGridLinesAndWorkdaysCanvas(context: CanvasRenderingContext2D) {
      if (!this.userActivity) {
         return;
      }

      // Weekends
      context.fillStyle = '#25292f';
      this.mapWeekends(this.userActivity.dailyActivity).forEach((value) => {
         context.fillRect(
            this.hourAxisSize + this.gridBlockSize * value.index,
            this.dateAxisSize,
            this.gridBlockSize,
            this.gridAreaHeightWithoutAxisHeight,
         );
      });
      context.fillStyle = '#191c1eaa';
      // Business hours
      context.fillRect(
         this.hourAxisSize,
         this.dateAxisSize + this.gridBlockSize * 8,
         this.gridAreaWidthWithoutAxisHeight,
         this.gridBlockSize * 9,
      );

      if (this.showGridLines) {
         // Hour lines
         context.strokeStyle = '#484f56';
         range(0, 24).forEach((value, index) => {
            context.beginPath();
            context.lineWidth = value % 6 !== 0 ? 0.5 : 1;
            context.moveTo(0, this.dateAxisSize + this.gridBlockSize * value);
            context.lineTo(
               this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize,
               this.dateAxisSize + this.gridBlockSize * value,
            );
            context.stroke();
         });

         // Date lines
         range(0, this.userActivity.dailyActivity.length).forEach((value, index) => {
            context.beginPath();
            context.lineWidth = 0.5;
            context.moveTo(this.hourAxisSize + value * this.gridBlockSize, 0);
            context.lineTo(
               this.hourAxisSize + value * this.gridBlockSize,
               this.gridAreaHeightWithoutAxisHeight + this.dateAxisSize,
            );
            context.stroke();
         });

         // Top line beneath the date axis
         context.lineWidth = 2;
         context.beginPath();
         context.moveTo(0, this.dateAxisSize + this.gridAreaHeightWithoutAxisHeight);
         context.lineTo(
            this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize,
            this.dateAxisSize + this.gridAreaHeightWithoutAxisHeight,
         );
         context.stroke();

         // End line
         context.beginPath();
         context.moveTo(this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize, 0);
         context.lineTo(
            this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize,
            this.dateAxisSize + this.gridAreaHeightWithoutAxisHeight,
         );
         context.stroke();

         // Line next to hour axis
         context.beginPath();
         context.moveTo(this.hourAxisSize, 0);
         context.lineTo(this.hourAxisSize, this.gridAreaHeightWithoutAxisHeight + this.dateAxisSize);
         context.stroke();
      }
   }

   private generateHueMap(userDailyActivity: IUserDailyActivity[]): any {
      const sortedValues = userDailyActivity
         .map((x) => x.hourlyComments)
         .reduce((acc, curr) => [...acc, ...curr], [])
         .sort((a, b) => a - b);

      const [_, ...uniqValues] = uniq(sortedValues);

      let logarithicValues = uniqValues.map((x) => (x === 1 ? 0.5 : Math.log2(x)));

      const max = this.fixedColorScale
         ? Math.log2(this.maxValue)
         : logarithicValues[logarithicValues.length - 1];
      if (this.fixedColorScale) {
         logarithicValues = logarithicValues.map((x) => (x > max ? max : x));
      }
      const colorValues = logarithicValues.map((x) => {
         let colorRange = max - logarithicValues[0];
         colorRange = colorRange === 0 ? 1 : colorRange;
         const currentValue = x - logarithicValues[0];
         return 210 - Math.round((currentValue / colorRange) * 210);
      });
      return zipToObject(uniqValues, colorValues);
   }

   private mapDataToHeatmap(data: IUserDailyActivity, forumId): IHeatMapEntry[] {
      const date = new Date(data.date);
      if (!forumId) {
         return data.hourlyComments
            .map((x, i) => ({ entry: x, index: i, time: new Date(date).setHours(i) }) as any)
            .filter((x) => x.entry > 0);
      }
      return data.hourlyCommentsByForum
         .map((x) => x[forumId] || 0)
         .map(
            (x, i) =>
               ({
                  entry: x,
                  index: i,
                  time: new Date(date).setHours(i),
                  forumId,
               }) as any,
         )
         .filter((x) => x.entry > 0);
   }

   private mapWeekdays(activity: IUserDailyActivity[]): IDayData[] {
      return activity
         .map((x, index) => ({ dayOfWeek: x.dayOfWeek, index }))
         .filter((x) => !(x.dayOfWeek === 6 || x.dayOfWeek === 0));
   }

   private mapWeekends(activity: IUserDailyActivity[]): IDayData[] {
      return activity
         .map((x, index) => ({ dayOfWeek: x.dayOfWeek, index }))
         .filter((x) => x.dayOfWeek === 6 || x.dayOfWeek === 0);
   }

   private mouseOverTile(value: IHeatMapEntry | null) {
      this.currentTile = value;
   }

   private setGridConstraints() {
      if (!this.userActivity) {
         return;
      }

      this.gridAreaWidthWithoutAxisHeight = this.gridBlockSize * this.userActivity.dailyActivity.length;
      this.fullGridWidth = this.gridAreaWidthWithoutAxisHeight + this.hourAxisSize;
   }

   private setGridFixedConstraints() {
      this.extraPaddingRight = 55;
      this.hourAxisSize = this.displayDateAxis ? this.gridBlockSize * 1.5 : 0;
      this.dateAxisSize = this.displayHourAxis ? this.gridBlockSize * 3.3 : 0;
      this.gridAreaHeightWithoutAxisHeight = this.gridBlockSize * 24;
      this.fullGridHeight = this.gridAreaHeightWithoutAxisHeight + this.dateAxisSize;
      this.heatmapContainer.nativeElement.style.height = this.fullGridHeight + this.extraPadding + 'px';
   }

   // #endregion Private Methods (12)
}
