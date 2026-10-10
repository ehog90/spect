import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { IUserActivity, IUserDailyActivity, IWatchedForum } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { format } from 'date-fns/format';
import { Observable, forkJoin, of } from 'rxjs';
import { createMonitorSignal, monitorSignal } from 'rxjs-stream-monitor';
import { filter, map, switchMap } from 'rxjs/operators';
import { ForumColoringDirective } from '../../../directives/forum-coloring.directive';
import { Heatmap3dComponent } from '../heatmap-3d/heatmap-3d.component';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';

export interface IHeatMapEntry {
   entry: number;
   forumId?: string;
   index: number;
   time: Date;
   userId: string;
}

export interface IDayData {
   dayOfWeek: number;
   index: number;
}

interface IHeatmapCell {
   key: string;
   day: number;
   hour: number;
   count: number;
   x: number;
   y: number;
   color: string;
   delay: number;
   label: string;
   time: Date;
}

interface IHeatmapColumn {
   index: number;
   x: number;
   label: string;
   weekend: boolean;
}

@Component({
   selector: 'regor-heatmap',
   templateUrl: './heatmap.component.html',
   styleUrl: './heatmap.component.scss',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [ForumColoringDirective, ForumGlyphComponent, UiButtonComponent, Heatmap3dComponent],
})
export class HeatmapComponent {
   private readonly backendService = inject(BackendService);
   private readonly essentialDataService = inject(EssentialDataService);
   private readonly userDataService = inject(UserDataService);

   public readonly activity = input<IUserActivity | null>(null);
   public readonly animations = input(true);
   public readonly allow3d = input(true);
   public readonly displayControls = input(true);
   public readonly displayCounts = input(true);
   public readonly displayDateAxis = input(true);
   public readonly displayHourAxis = input(true);
   public readonly extraPadding = input(1);
   public readonly fixedColorScale = input(false);
   public readonly fromUserProfile = input(true);
   public readonly gridBlockSize = input(16);
   public readonly maxValue = input(120);
   public readonly showGridLines = input(true);
   public readonly userId = input<string | null>(null);

   public readonly heatmapEntryClick = output<IHeatMapEntry>();

   public readonly streamMonitor = createMonitorSignal();
   public readonly userActivity = signal<IUserActivity | null>(null);
   public readonly watchedForums = signal<IWatchedForum[]>([]);
   public readonly currentForum = signal<string | null>(null);
   public readonly is3d = signal(false);

   public readonly cells3d = computed(() =>
      this.cells().map(({ count, color, day, hour, label }) => ({ count, color, day, hour, label })),
   );

   public readonly activeForums = computed(() => {
      const activity = this.userActivity();
      const watched = this.watchedForums();
      if (!activity) {
         return [];
      }
      return activity.activeForums
         .map((active) => watched.find((forum) => forum.disqusID === active.forumId))
         .filter((forum): forum is IWatchedForum => !!forum);
   });

   public readonly hourAxisSize = computed(() => (this.displayHourAxis() ? this.gridBlockSize() * 1.5 : 0));
   public readonly dateAxisSize = computed(() =>
      this.displayDateAxis() ? Math.max(this.gridBlockSize() * 3.3, 70) : 0,
   );
   public readonly hours = Array.from({ length: 24 }, (_, hour) => hour);

   public readonly days = computed(() => this.userActivity()?.dailyActivity ?? []);
   public readonly gridWidth = computed(() => this.gridBlockSize() * this.days().length);
   public readonly gridHeight = computed(() => this.gridBlockSize() * 24);
   public readonly svgWidth = computed(
      () => this.hourAxisSize() + this.gridWidth() + this.extraPadding() + 55,
   );
   public readonly svgHeight = computed(() => this.dateAxisSize() + this.gridHeight() + this.extraPadding());

   public readonly columns = computed<IHeatmapColumn[]>(() => {
      const block = this.gridBlockSize();
      const origin = this.hourAxisSize();
      return this.days().map((day, index) => ({
         index,
         x: origin + index * block,
         label: format(new Date(day.date), 'yyyy.MM.dd'),
         weekend: day.dayOfWeek === 0 || day.dayOfWeek === 6,
      }));
   });

   private readonly hueMap = computed(() => this.generateHueMap(this.days()));

   public readonly cells = computed<IHeatmapCell[]>(() => {
      const block = this.gridBlockSize();
      const originX = this.hourAxisSize();
      const originY = this.dateAxisSize();
      const forumId = this.currentForum();
      const hues = this.hueMap();
      const cells: IHeatmapCell[] = [];

      this.days().forEach((day, dayIndex) => {
         this.hourlyCounts(day, forumId).forEach((count, hour) => {
            if (count <= 0) {
               return;
            }
            const time = new Date(day.date);
            time.setHours(hour);
            cells.push({
               key: `${dayIndex}-${hour}`,
               day: dayIndex,
               hour,
               count,
               x: originX + dayIndex * block,
               y: originY + hour * block,
               color: `hsl(${hues[count] ?? 0},100%,50%)`,
               delay: Math.min(dayIndex * 6 + hour * 4, 900),
               label: `${format(time, 'yyyy.MM.dd HH:00')} – ${count} komment`,
               time,
            });
         });
      });
      return cells;
   });

   constructor() {
      toObservable(
         computed(() => ({
            userId: this.userId(),
            activity: this.activity(),
            fromUserProfile: this.fromUserProfile(),
         })),
      )
         .pipe(
            filter(({ userId }) => !!userId),
            switchMap(({ userId, activity, fromUserProfile }) =>
               forkJoin([
                  this.activitySource(userId as string, activity, fromUserProfile),
                  this.essentialDataService.getWatchedForums(),
               ]).pipe(monitorSignal(this.streamMonitor)),
            ),
            takeUntilDestroyed(),
         )
         .subscribe(([activity, watchedForums]) => {
            this.currentForum.set(null);
            this.watchedForums.set(watchedForums);
            this.userActivity.set(activity);
         });
   }

   public click3dCell(cell: { day: number; hour: number }) {
      const match = this.cells().find((c) => c.day === cell.day && c.hour === cell.hour);
      if (match) {
         this.clickCell(match);
      }
   }

   public selectForum(forumId: string | null) {
      this.currentForum.set(forumId);
   }

   public clickCell(cell: IHeatmapCell) {
      this.heatmapEntryClick.emit({
         entry: cell.count,
         forumId: this.currentForum() ?? undefined,
         index: cell.hour,
         time: cell.time,
         userId: this.userId() as string,
      });
   }

   private activitySource(
      userId: string,
      activity: IUserActivity | null,
      fromUserProfile: boolean,
   ): Observable<IUserActivity> {
      if (activity && fromUserProfile) {
         return of(activity);
      }
      return fromUserProfile
         ? this.userDataService.getUserData(userId, true, true, false).pipe(map((x) => x.hourlyStatistics))
         : this.backendService.getUserActivityForHeatmap(userId);
   }

   private hourlyCounts(day: IUserDailyActivity, forumId: string | null): number[] {
      return forumId ? day.hourlyCommentsByForum.map((byForum) => byForum[forumId] || 0) : day.hourlyComments;
   }

   private generateHueMap(days: IUserDailyActivity[]): Record<number, number> {
      const unique = new Set<number>();
      days.forEach((day) => day.hourlyComments.forEach((value) => value > 0 && unique.add(value)));
      const values: number[] = [];
      unique.forEach((value) => values.push(value));
      values.sort((a, b) => a - b);
      if (!values.length) {
         return {};
      }

      const fixed = this.fixedColorScale();
      const rawLogs = values.map((value) => (value === 1 ? 0.5 : Math.log2(value)));
      const max = fixed ? Math.log2(this.maxValue()) : rawLogs[rawLogs.length - 1];
      const logs = fixed ? rawLogs.map((log) => Math.min(log, max)) : rawLogs;
      const range = max - logs[0] || 1;

      const hues: Record<number, number> = {};
      values.forEach((value, index) => {
         hues[value] = 210 - Math.round(((logs[index] - logs[0]) / range) * 210);
      });
      return hues;
   }
}
