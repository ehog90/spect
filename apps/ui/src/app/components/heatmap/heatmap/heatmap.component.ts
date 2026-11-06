import {
   Component,
   DestroyRef,
   ElementRef,
   computed,
   effect,
   inject,
   input,
   output,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { WatchedForum } from '@app/types/forum.type';
import { UserActivity, UserDailyActivity } from '@app/types/user.type';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { Virtualizer, elementScroll, observeElementOffset, observeElementRect } from '@tanstack/virtual-core';
import { format } from 'date-fns/format';
import { Observable, forkJoin, of } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { filter, map, switchMap } from 'rxjs/operators';
import { Heatmap3dComponent } from '../heatmap-3d/heatmap-3d.component';
import { ForumToggleComponent } from '../../forum-toggle/forum-toggle.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';

export type HeatMapEntry = {
   entry: number;
   forumId?: string;
   index: number;
   time: Date;
   userId: string;
};

export type DayData = {
   dayOfWeek: number;
   index: number;
};

type HeatmapCell = {
   key: string;
   day: number;
   hour: number;
   count: number;
   color: string;
   delay: number;
   label: string;
   time: Date;
};

type HeatmapColumn = {
   index: number;
   x: number;
   label: string;
   weekend: boolean;
};

type GridBrick = {
   key: string;
   day: number;
   hour: number;
   major: boolean;
   last: boolean;
};

type SkeletonBrick = {
   key: string;
   day: number;
   hour: number;
   delay: number;
};

@Component({
   selector: 'regor-heatmap',
   templateUrl: './heatmap.component.html',
   styleUrl: './heatmap.component.scss',
   imports: [ForumToggleComponent, UiButtonComponent, Heatmap3dComponent],
})
export class HeatmapComponent {
   private readonly backendService = inject(BackendService);
   private readonly essentialDataService = inject(EssentialDataService);
   private readonly userDataService = inject(UserDataService);

   public readonly activity = input<UserActivity | null>(null);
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

   public readonly heatmapEntryClick = output<HeatMapEntry>();

   public readonly streamMonitor = createMonitorSignal();
   public readonly userActivity = signal<UserActivity | null>(null);
   public readonly watchedForums = signal<WatchedForum[]>([]);
   public readonly currentForum = signal<string | null>(null);
   public readonly is3d = signal(false);
   public readonly showForums = signal(false);

   public readonly cells3d = computed(() =>
      this.cells().map(({ count, color, day, hour, label }) => ({ count, color, day, hour, label })),
   );

   private readonly SKELETON_DAYS = 90;
   private readonly SKELETON_WAVE_STEP_MS = 40;
   private readonly SKELETON_CYCLE_MS = 1600;
   // Must cover the date header's lean (see .hm-date-axis): labels of columns left of the viewport reach into it.
   private readonly OVERSCAN_COLUMNS = 8;
   private readonly INTRO_ANIMATION_MS = 1500;
   private readonly INITIAL_VISIBLE_COLUMNS = 60;

   private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
   private readonly virtualizer = signal<Virtualizer<HTMLElement, Element> | null>(null);
   private readonly visibleRange = signal({ start: 0, end: this.INITIAL_VISIBLE_COLUMNS });
   private introTimer?: ReturnType<typeof setTimeout>;
   public readonly introAnimating = signal(true);

   public readonly isLoading = computed(() => this.streamMonitor().isActive && !this.userActivity());
   // `awaiting` (not `isLoading`) so the toolbar is already there before the stream turns active.
   public readonly show3dToggle = computed(
      () => this.allow3d() && (this.awaiting() || !!this.userActivity()?.allComments),
   );
   public readonly showForumToggle = computed(
      () => this.displayControls() && (this.awaiting() || this.activeForums().length > 0),
   );
   public readonly skeletonDays = computed(() => this.days().length || this.SKELETON_DAYS);
   public readonly gridDayCount = computed(() => (this.isLoading() ? this.skeletonDays() : this.days().length));
   public readonly skeletonBricks = computed<SkeletonBrick[]>(() => {
      const { start, end } = this.visibleRange();
      const bricks: SkeletonBrick[] = [];

      for (let day = start; day < Math.min(end, this.skeletonDays()); day++) {
         for (const hour of this.hours) {
            bricks.push({
               key: `${day}-${hour}`,
               day,
               hour,
               delay: ((day + hour) * this.SKELETON_WAVE_STEP_MS) % this.SKELETON_CYCLE_MS,
            });
         }
      }
      return bricks;
   });

   public readonly activeForums = computed(() => {
      const activity = this.userActivity();
      const watched = this.watchedForums();
      if (!activity) {
         return [];
      }
      return activity.activeForums
         .map((active) => watched.find((forum) => forum.disqusID === active.forumId))
         .filter((forum): forum is WatchedForum => !!forum);
   });

   public readonly hourAxisSize = computed(() => (this.displayHourAxis() ? this.gridBlockSize() * 1.5 : 0));
   public readonly dateAxisSize = computed(() =>
      this.displayDateAxis() ? Math.max(this.gridBlockSize() * 4, 64) : 0,
   );
   public readonly hours = Array.from({ length: 24 }, (_, hour) => hour);

   // True from the first render until the activity arrives, including the tick before the stream becomes active.
   public readonly awaiting = computed(() => !this.userActivity() && !!this.userId());
   public readonly isEmpty = computed(() => !this.streamMonitor().isActive && this.userActivity()?.allComments === 0);
   // Chart height (date header + 24 hour rows + bottom padding). Reserved inside the scroller so the idle, skeleton
   // and loaded states have the same height whatever the scrollbar thickness is.
   public readonly reservedHeight = computed(() =>
      this.isEmpty() ? 0 : this.dateAxisSize() + this.hours.length * this.gridBlockSize() + this.extraPadding(),
   );

   public readonly days = computed(() => this.userActivity()?.dailyActivity ?? []);
   public readonly columns = computed<HeatmapColumn[]>(() => {
      const block = this.gridBlockSize();
      return this.days().map((day, index) => ({
         index,
         x: index * block,
         label: format(new Date(day.date), 'yyyy.MM.dd'),
         weekend: day.dayOfWeek === 0 || day.dayOfWeek === 6,
      }));
   });

   // Only the columns inside the horizontal viewport (plus overscan) are rendered; grid placement is explicit,
   // so skipped columns need no spacers.
   public readonly visibleColumns = computed(() => {
      const { start, end } = this.visibleRange();
      return this.columns().slice(start, end);
   });

   // Empty bricks under the real cells; they carry the horizontal grid lines (thick every 6th hour, like the y axis).
   public readonly gridBricks = computed<GridBrick[]>(() => {
      const { start, end } = this.visibleRange();
      const bricks: GridBrick[] = [];

      for (let day = start; day < Math.min(end, this.days().length); day++) {
         for (const hour of this.hours) {
            bricks.push({
               key: `${day}-${hour}`,
               day,
               hour,
               major: hour % 6 === 0,
               last: hour === this.hours.length - 1,
            });
         }
      }
      return bricks;
   });

   private readonly hueMap = computed(() => this.generateHueMap(this.days()));

   public readonly legend = computed(() => {
      const counts = Object.keys(this.hueMap()).map(Number);
      if (!counts.length) {
         return null;
      }
      const max = Math.max(...counts);
      return { min: Math.min(...counts), max: this.fixedColorScale() ? Math.max(max, this.maxValue()) : max };
   });

   public readonly cells = computed<HeatmapCell[]>(() => {
      const forumId = this.currentForum();
      const hues = this.hueMap();
      const cells: HeatmapCell[] = [];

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
               color: `hsl(${hues[count] ?? 0} 85% 56%)`,
               delay: Math.min(dayIndex * 6 + hour * 4, 900),
               label: `${format(time, 'yyyy.MM.dd HH:00')} – ${count} komment`,
               time,
            });
         });
      });
      return cells;
   });

   public readonly visibleCells = computed(() => {
      const { start, end } = this.visibleRange();
      return this.cells().filter((cell) => cell.day >= start && cell.day < end);
   });

   constructor() {
      this.setupVirtualizer();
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
            this.restartIntroAnimation();
         });
   }

   private setupVirtualizer() {
      const destroyRef = inject(DestroyRef);
      destroyRef.onDestroy(() => clearTimeout(this.introTimer));

      effect((onCleanup) => {
         const element = this.scroller()?.nativeElement;
         if (!element) {
            this.virtualizer.set(null);
            return;
         }
         const virtualizer: Virtualizer<HTMLElement, Element> = new Virtualizer<HTMLElement, Element>({
            count: 0,
            horizontal: true,
            overscan: this.OVERSCAN_COLUMNS,
            estimateSize: () => this.gridBlockSize(),
            getScrollElement: () => element,
            observeElementRect,
            observeElementOffset,
            scrollToFn: elementScroll,
            onChange: () => this.syncVisibleRange(virtualizer),
         });
         const unmount = virtualizer._didMount();
         virtualizer._willUpdate();
         this.virtualizer.set(virtualizer);
         onCleanup(() => {
            unmount();
            this.virtualizer.set(null);
         });
      });

      effect(() => {
         const virtualizer = this.virtualizer();
         if (!virtualizer) {
            return;
         }
         const block = this.gridBlockSize();
         virtualizer.setOptions({
            ...virtualizer.options,
            count: this.gridDayCount(),
            estimateSize: () => block,
            // The plot starts after the hour axis inside the scrolled content.
            scrollMargin: this.hourAxisSize(),
         });
         virtualizer.measure();
         virtualizer._willUpdate();
         this.syncVisibleRange(virtualizer);
      });
   }

   private syncVisibleRange(virtualizer: Virtualizer<HTMLElement, Element>) {
      const items = virtualizer.getVirtualItems();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
         return;
      }
      const next = { start: first.index, end: last.index + 1 };
      const current = untracked(() => this.visibleRange());
      if (next.start !== current.start || next.end !== current.end) {
         this.visibleRange.set(next);
      }
   }

   private restartIntroAnimation() {
      clearTimeout(this.introTimer);
      this.introAnimating.set(true);
      this.introTimer = setTimeout(() => this.introAnimating.set(false), this.INTRO_ANIMATION_MS);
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

   public clickCell(cell: HeatmapCell) {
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
      activity: UserActivity | null,
      fromUserProfile: boolean,
   ): Observable<UserActivity> {
      if (activity && fromUserProfile) {
         return of(activity);
      }
      return fromUserProfile
         ? this.userDataService.getUserData(userId, true, true, false).pipe(map((x) => x.hourlyStatistics))
         : this.backendService.getUserActivityForHeatmap(userId);
   }

   private hourlyCounts(day: UserDailyActivity, forumId: string | null): number[] {
      return forumId ? day.hourlyCommentsByForum.map((byForum) => byForum[forumId] || 0) : day.hourlyComments;
   }

   private generateHueMap(days: UserDailyActivity[]): Record<number, number> {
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
