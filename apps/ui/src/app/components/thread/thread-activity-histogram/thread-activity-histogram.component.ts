import {
   Component,
   DestroyRef,
   ElementRef,
   afterNextRender,
   afterRenderEffect,
   computed,
   effect,
   inject,
   input,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivityRange } from '@app/types/chart.type';
import { VisualData } from '@app/types/forum.type';
import { ThreadStatPoint, StreamingTimeWindow } from '@app/types/thread.type';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { ThreadDataService } from '@services/data/thread-data.service';
import { LiveDataService } from '@services/live-data.service';
import { AppScrollService } from '@services/app-scroll.service';
import { format } from 'date-fns';
import { Subject, interval } from 'rxjs';
import { debounceTime, filter, switchMap } from 'rxjs/operators';
import { ForumColoringDirective } from '../../../directives/forum-coloring.directive';
import { CdkConnectedOverlay, ConnectedPosition } from '@angular/cdk/overlay';
import { ActivityLaneCounts, ActivityScaleService } from './activity-scale.service';

/** Resolution of the stored stats; a `detailed` histogram wide enough asks for finer ones. */
const BUCKET_MINUTES = 10;
const FINE_BUCKET_MINUTES = 1;
/** Plot width, px, from which a `detailed` histogram uses the fine buckets. */
const FINE_MIN_WIDTH = 700;
/** Quiet time after the last live tick before the stats are reloaded from the backend. */
const LIVE_RELOAD_DEBOUNCE_MS = 2_000;
/** How often the axis end follows the clock. */
const CLOCK_TICK_MS = 60_000;
let instanceSequence = 0;

/** Lane height bounds; lanes grow with the plot on large screens. */
const MIN_LANE_HEIGHT = 11;
const MAX_LANE_HEIGHT = 30;
const LANE_GAP = 4;
/** Horizontal room one bucket may take when there is plenty of space (bar + gap). Keeps sparse data compact. */
const MAX_SLOT = 9;
/** Below this per-bucket width adjacent buckets are merged into coarser bars. */
const MIN_SLOT = 4;
const BAR_RATIO = 0.64;
const MIN_BAR_WIDTH = 2;
const MIN_STREAM_WIDTH = 3;
/** A saved window this close to now is still open: the broker saves once a minute. */
const STREAM_GAP_MS = 2 * 60_000;

type HistogramLane = {
   key: 'comments' | 'votes' | 'downvotes';
   icon: IconProp;
   label: string;
   /** Bar gradient colour; `currentColor` follows the card's text colour. */
   color: string;
   /** Gradient stop opacities, top to bottom. */
   opacity: [number, number];
};

type ActiveLane = {
   lane: HistogramLane;
   /** Index into `LANES` and into bar values; the drawn row is the position in the active list. */
   index: number;
};

type HistogramBar = {
   x: number;
   start: number;
   end: number;
   /** Entirely before the thread was created; its empty dots are not drawn. */
   beforeStart: boolean;
   /** One value per lane, in `LANES` order. */
   values: number[];
   /** The thread was streamed live during part of the bar's span. */
   streamed: boolean;
};

/** A live streaming interval in ms. */
type TimeSpan = {
   from: number;
   to: number;
};

type HistogramModel = {
   bars: HistogramBar[];
   barWidth: number;
   slot: number;
   width: number;
   height: number;
   /** Time span of one bar in ms (a multiple of the bucket size). */
   step: number;
   spansDays: boolean;
   maxima: number[];
   totals: number[];
   /** X of the thread's creation time; `null` when it is outside the axis. */
   startX: number | null;
   /** Horizontal extents of the live streaming intervals on the axis. */
   streams: { x: number; width: number }[];
};

type HistogramHover = {
   index: number;
   left: number;
   time: string;
};

type LaneCounts = ActivityLaneCounts;

const LANES: HistogramLane[] = [
   { key: 'comments', icon: 'comment', label: 'komment', color: 'currentColor', opacity: [1, 0.55] },
   { key: 'votes', icon: 'thumbs-up', label: 'szavazat', color: 'currentColor', opacity: [0.7, 0.3] },
   { key: 'downvotes', icon: 'thumbs-down', label: 'negatív', color: '#ff6b6b', opacity: [0.95, 0.5] },
];

const floorBucket = (t: number, size: number) => Math.floor(t / size) * size;

/** Tooltip sits above the plot; it flips below when there is no room. */
const TIP_POSITIONS: ConnectedPosition[] = [
   { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -8 },
   { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 8 },
];

/**
 * Compact activity histogram of a thread: one swim lane per metric (comments, votes) over a shared time axis,
 * built from the backend's buckets (10 minutes, or 1 minute for a wide `detailed` histogram). Bars are vertically centred in their lane so the shape reads like
 * a waveform; empty buckets are drawn as faint dots so gaps stay visible.
 *
 * - `range` fixes the axis (used on the main screen so every card lines up); without it the thread's own
 *   first/last bucket is used.
 * - Width follows the container; when the buckets would get thinner than `MIN_SLOT` px they are merged
 *   into coarser bars, and when there is more room than `MAX_SLOT` px per bucket the chart stops growing.
 * - Intervals in which the thread was streamed live are shaded and underlined.
 * - Stats are fetched lazily when the host scrolls near the viewport, and live tick events bump the
 *   current bucket in place.
 */
@Component({
   selector: 'regor-thread-activity-histogram',
   template: `
      <div
         class="tah"
         [class.tah-has-hover]="hover() !== null"
         [class.tah-compact]="activeLanes().length < lanes.length"
         [style.--tah-lane]="laneSize() + 'px'"
      >
         <div class="tah-rails" aria-hidden="true">
            @for (entry of activeLanes(); track entry.lane.key) {
               <span class="tah-rail" [title]="entry.lane.label">
                  <fa-icon [icon]="entry.lane.icon" />
               </span>
            }
         </div>

         <div class="tah-totals" aria-hidden="true">
            @for (entry of activeLanes(); track entry.lane.key) {
               <span class="tah-total">{{ chart()?.totals?.[entry.index] ?? '' }}</span>
            }
         </div>

         <div class="tah-plot" #plot>
            @if (chart(); as m) {
               <svg
                  class="tah-svg"
                  [attr.width]="m.width"
                  [attr.height]="m.height"
                  [attr.viewBox]="'0 0 ' + m.width + ' ' + m.height"
                  role="img"
                  [attr.aria-label]="ariaLabel()"
                  (pointermove)="onPointerMove($event, m)"
                  (pointerleave)="hover.set(null)"
               >
                  <defs>
                     @for (lane of lanes; track lane.key) {
                        <linearGradient [attr.id]="gradientId + '-' + lane.key" x1="0" y1="0" x2="0" y2="1">
                           <stop
                              offset="0"
                              [attr.stop-color]="lane.color"
                              [attr.stop-opacity]="lane.opacity[0]"
                           />
                           <stop
                              offset="1"
                              [attr.stop-color]="lane.color"
                              [attr.stop-opacity]="lane.opacity[1]"
                           />
                        </linearGradient>
                     }
                  </defs>
                  @for (stream of m.streams; track $index) {
                     <rect
                        class="tah-stream"
                        [attr.x]="stream.x"
                        y="0"
                        [attr.width]="stream.width"
                        [attr.height]="m.height"
                        rx="2"
                     />
                     <rect
                        class="tah-stream-line"
                        [attr.x]="stream.x"
                        [attr.y]="m.height + 2"
                        [attr.width]="stream.width"
                        height="2"
                        rx="1"
                     />
                  }
                  @if (m.startX !== null) {
                     <line
                        class="tah-start"
                        [attr.x1]="m.startX"
                        [attr.x2]="m.startX"
                        y1="0"
                        [attr.y2]="m.height"
                     />
                  }
                  @if (hover(); as h) {
                     <rect
                        class="tah-hover-col"
                        [attr.x]="m.bars[h.index].x - (m.slot - m.barWidth) / 2"
                        y="0"
                        [attr.width]="m.slot"
                        [attr.height]="m.height"
                        [attr.rx]="Math.min(3, m.slot / 2)"
                     />
                  }
                  @for (bar of m.bars; track bar.start; let bi = $index) {
                     <g class="tah-col" [class.tah-col-hovered]="hover()?.index === bi">
                        @for (entry of activeLanes(); track entry.lane.key; let pi = $index) {
                           @if (bar.values[entry.index] > 0) {
                              <rect
                                 [class]="'tah-bar tah-lane-' + entry.lane.key"
                                 [attr.fill]="'url(#' + gradientId + '-' + entry.lane.key + ')'"
                                 [attr.x]="bar.x"
                                 [attr.y]="
                                    barY(bar.values[entry.index], m.maxima[entry.index], m.barWidth, pi)
                                 "
                                 [attr.width]="m.barWidth"
                                 [attr.height]="
                                    barHeight(bar.values[entry.index], m.maxima[entry.index], m.barWidth)
                                 "
                                 [attr.rx]="m.barWidth / 2"
                              />
                           } @else if (!bar.beforeStart) {
                              <circle
                                 class="tah-dot"
                                 [attr.cx]="bar.x + m.barWidth / 2"
                                 [attr.cy]="laneCenter(pi)"
                                 [attr.r]="Math.min(1.1, m.barWidth / 4)"
                              />
                           }
                        }
                     </g>
                  }
               </svg>
            }
         </div>

         <ng-template
            cdkConnectedOverlay
            [cdkConnectedOverlayOrigin]="plotRef()"
            [cdkConnectedOverlayOpen]="hover() !== null"
            [cdkConnectedOverlayPositions]="positions"
            [cdkConnectedOverlayOffsetX]="tipOffsetX()"
         >
            @if (hover(); as h) {
               @if (chart(); as m) {
                  <div class="tah-tip" regorForumColoring [visualData]="visualData()">
                     <div class="tah-tip-time">{{ h.time }}</div>
                     @for (entry of activeLanes(); track entry.lane.key) {
                        <div
                           class="tah-tip-row"
                           [class.tah-tip-row-muted]="m.bars[h.index].values[entry.index] === 0"
                        >
                           <fa-icon [icon]="entry.lane.icon" />
                           <b>{{ m.bars[h.index].values[entry.index] }}</b>
                           <span>{{ entry.lane.label }}</span>
                        </div>
                     }
                     @if (m.bars[h.index].streamed) {
                        <div class="tah-tip-row">
                           <fa-icon icon="tower-broadcast" />
                           <span>élő közvetítés</span>
                        </div>
                     }
                  </div>
               }
            }
         </ng-template>
      </div>
   `,
   styleUrls: ['./thread-activity-histogram.component.scss'],
   host: {
      '[class.tah-idle]': 'chart() === null && !reserve()',
      '[class.tah-reserved]': 'chart() === null && reserve()',
      '[attr.aria-busy]': 'reserve() && counts() === null',
   },
   imports: [CdkConnectedOverlay, FaIconComponent, ForumColoringDirective],
})
export class ThreadActivityHistogramComponent {
   private readonly destroyRef = inject(DestroyRef);
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly liveDataService = inject(LiveDataService);
   private readonly threadDataService = inject(ThreadDataService);
   private readonly appScroll = inject(AppScrollService);

   readonly plotRef = viewChild.required<ElementRef<HTMLDivElement>>('plot');
   private readonly overlay = viewChild(CdkConnectedOverlay);

   private readonly visible = signal(false);
   private readonly width = signal(0);
   private readonly plotHeight = signal(0);
   private readonly now = signal(Date.now());
   private readonly loads = new Subject<boolean>();
   private readonly refreshes = new Subject<void>();
   private readonly reportId = `histogram-${++instanceSequence}`;
   public readonly gradientId = `tah-grad-${instanceSequence}`;
   private readonly scale = inject(ActivityScaleService, { optional: true });

   // #region Properties (7)

   public readonly threadId = input.required<string>();
   /** Fixed axis; `null` means "fit the thread's own data". */
   public readonly range = input<ActivityRange | null>(null);
   /** When the thread was created; empty buckets before it are not drawn and a start marker is shown. */
   public readonly created = input<Date | string | null>(null);
   /** Forum colours for the tooltip; the tooltip stays unstyled until these arrive. */
   public readonly visualData = input<VisualData | undefined>(undefined);
   /** Widest a bucket may get, px; raise it to let a short span fill a wide card. */
   public readonly maxSlot = input(MAX_SLOT);
   /** Show 1-minute instead of 10-minute buckets when the plot is wide enough. */
   public readonly detailed = input(false);
   /** Saved live streaming intervals of the thread. */
   public readonly streamingWindows = input<StreamingTimeWindow[] | undefined>(undefined);
   /** The thread is being streamed right now. */
   public readonly live = input(false);
   /**
    * Keep the full height from the start: a shimmer while loading, and every lane even without downvotes, so the card
    * around it does not move when the data arrives.
    */
   public readonly reserve = input(false);

   /** Bucket start (ms) → counts per lane. `null` until the first response arrives. */
   public readonly counts = signal<Map<number, LaneCounts> | null>(null);
   public readonly hover = signal<HistogramHover | null>(null);
   public readonly lanes = LANES;
   public readonly positions = TIP_POSITIONS;
   public readonly Math = Math;

   /** Intervals seen live by this client; the saved windows are only a snapshot taken with the thread. */
   private readonly liveSpans = signal<TimeSpan[]>([]);
   private wasLive = false;

   private readonly savedSpans = computed<TimeSpan[]>(() =>
      (this.streamingWindows() ?? []).map((w) => ({ from: Date.parse(w.from), to: Date.parse(w.to) })),
   );

   private readonly streamSpans = computed(() => [...this.savedSpans(), ...this.liveSpans()]);

   private readonly bucketMinutes = computed(() =>
      this.detailed() && this.width() >= FINE_MIN_WIDTH ? FINE_BUCKET_MINUTES : BUCKET_MINUTES,
   );
   private readonly bucketMs = computed(() => this.bucketMinutes() * 60_000);
   /** The width decides the resolution, so a detailed histogram waits for it. */
   private readonly sized = computed(() => !this.detailed() || this.width() > 0);

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {
      afterNextRender(() => this.observe());

      // The CDK only repositions on origin changes; re-apply it so the tooltip follows the hovered bar.
      afterRenderEffect(() => {
         this.tipOffsetX();
         this.overlay()?.overlayRef?.updatePosition();
      });

      effect(() => {
         const request = {
            visible: this.visible(),
            sized: this.sized(),
            threadId: this.threadId(),
            hours: this.hours(),
            bucketMinutes: this.bucketMinutes(),
         };
         if (request.visible && request.sized) {
            untracked(() => this.loads.next(true));
         }
      });

      this.loads
         .pipe(
            switchMap((reset) => {
               if (reset) {
                  this.counts.set(null);
               }
               return this.threadDataService.getThreadStats(this.threadId(), this.hours(), this.bucketMinutes());
            }),
            takeUntilDestroyed(),
         )
         .subscribe((points) => this.counts.set(this.toCounts(points)));

      this.refreshes
         .pipe(debounceTime(LIVE_RELOAD_DEBOUNCE_MS), takeUntilDestroyed())
         .subscribe(() => this.loads.next(false));

      this.liveDataService.tickEvents
         .pipe(
            filter((e) => e.threadId === this.threadId()),
            filter(
               (e) =>
                  e.eventType === 'COMMENT' ||
                  (e.eventType === 'VOTE' && Math.abs(e.voteDirection ?? 0) === 1),
            ),
            takeUntilDestroyed(),
         )
         .subscribe((e) => {
            if (this.counts() === null) {
               return;
            }
            if (e.eventType === 'COMMENT') {
               this.bump(0);
            } else {
               this.bump(1);
               if (e.voteDirection === -1) {
                  this.bump(2);
               }
            }
            this.refreshes.next();
         });

      interval(CLOCK_TICK_MS)
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.now.set(Date.now()));

      effect(() => {
         const live = this.live();
         this.now();
         untracked(() => this.trackLive(live));
      });

      effect(() => {
         const counts = this.counts();
         this.scale?.report(this.reportId, counts);
      });

      this.destroyRef.onDestroy(() => this.scale?.report(this.reportId, null));
   }

   // #endregion Constructors (1)

   // #region Public Accessors (5)

   /** Hours the stats request should look back so that the fixed range is fully covered. */
   private readonly hours = computed(() => {
      const range = this.range();
      return range ? Math.ceil((Date.now() - range.start.getTime()) / 3_600_000) + 1 : 0;
   });

   /** Lanes to draw. The downvotes lane only appears once the thread has downvotes within the axis. */
   public readonly activeLanes = computed<ActiveLane[]>(() => {
      const counts = this.counts();
      const range = this.range();
      const from = range ? floorBucket(range.start.getTime(), this.bucketMs()) : -Infinity;
      const downvotesIndex = LANES.findIndex((lane) => lane.key === 'downvotes');
      let hasDownvotes = false;
      for (const [bucket, laneCounts] of counts ?? []) {
         if (bucket >= from && (laneCounts[downvotesIndex] ?? 0) > 0) {
            hasDownvotes = true;
            break;
         }
      }
      return LANES.map((lane, index) => ({ lane, index })).filter(
         (entry) => entry.index !== downvotesIndex || hasDownvotes || this.reserve(),
      );
   });

   /** Lane height that fills the measured plot; the plot's own height is responsive in CSS. */
   public readonly laneSize = computed(() => {
      // Sized for the lanes in use; the plot's own height follows the lane count in CSS, so lanes keep the same size.
      const count = this.activeLanes().length;
      const fit = Math.floor((this.plotHeight() - LANE_GAP * (count - 1)) / count);
      return Math.min(MAX_LANE_HEIGHT, Math.max(MIN_LANE_HEIGHT, fit));
   });

   public readonly model = computed<HistogramModel | null>(() => {
      const counts = this.counts();
      const width = this.width();
      const range = this.range();
      if (!counts || width <= 0) {
         return null;
      }
      const laneSize = this.laneSize();
      // Thread payloads arrive as JSON, so `created` may be a string even though it is typed as a Date.
      const createdValue = this.created();
      const createdTime = createdValue ? new Date(createdValue).getTime() : NaN;
      const createdMs = Number.isNaN(createdTime) ? null : createdTime;
      const bucketMs = this.bucketMs();
      const floor = (t: number) => floorBucket(t, bucketMs);
      const createdBucket = createdMs === null ? null : floor(createdMs);
      const spans = this.streamSpans();

      let start: number;
      let end: number;
      if (range) {
         start = floor(range.start.getTime());
         end = Math.max(floor(range.end.getTime()), floor(this.now())) + bucketMs;
      } else {
         if (counts.size === 0) {
            return null;
         }
         const keys = [...counts.keys()];
         const first = Math.min(...keys, ...spans.map((s) => floor(s.from)));
         start = createdBucket !== null && createdBucket < first ? createdBucket : first;
         end = Math.max(...keys, ...spans.map((s) => floor(s.to))) + bucketMs;
      }

      const rawCount = Math.max(1, Math.round((end - start) / bucketMs));
      const merge = Math.max(1, Math.ceil((rawCount * MIN_SLOT) / width));
      const barCount = Math.ceil(rawCount / merge);
      const slot = Math.min(this.maxSlot(), width / barCount);
      const barWidth = Math.max(MIN_BAR_WIDTH, slot * BAR_RATIO);
      const step = merge * bucketMs;
      const laneCount = LANES.length;
      const activeCount = this.activeLanes().length;

      const bars: HistogramBar[] = Array.from({ length: barCount }, (_, i) => {
         const barStart = start + i * step;
         const barEnd = Math.min(barStart + step, end);
         // Newest bucket goes leftmost: chronological index i is drawn at slot (barCount - 1 - i).
         return {
            x: (barCount - 1 - i) * slot + (slot - barWidth) / 2,
            start: barStart,
            end: barEnd,
            beforeStart: createdBucket !== null && barEnd <= createdBucket,
            values: new Array<number>(laneCount).fill(0),
            streamed: spans.some((s) => s.from < barEnd && s.to >= barStart),
         };
      });

      for (const [bucket, laneCounts] of counts) {
         if (bucket < start || bucket >= end) {
            continue;
         }
         const target = bars[Math.floor((bucket - start) / step)].values;
         for (let li = 0; li < laneCount; li++) {
            target[li] += laneCounts[li] ?? 0;
         }
      }

      let startX: number | null = null;
      if (createdMs !== null && createdBucket !== null && createdBucket >= start && createdMs < end) {
         // Snap to the centre of the bar holding the creation time, so the line lines up with the first item drawn.
         const index = Math.floor((createdBucket - start) / step);
         startX = bars[index].x + barWidth / 2;
      }

      // Same reversed axis as the bars: later times are further left.
      const axisEnd = start + barCount * step;
      const toX = (time: number) => ((axisEnd - time) / step) * slot;
      const streams = spans
         .filter((s) => s.to >= start && s.from < axisEnd)
         .map((s) => {
            const left = toX(Math.min(s.to, axisEnd));
            const width = Math.max(MIN_STREAM_WIDTH, toX(Math.max(s.from, start)) - left);
            return { x: Math.min(left, barCount * slot - width), width };
         });

      const localMaxima = LANES.map((_, li) => Math.max(0, ...bars.map((b) => b.values[li])));
      const shared = this.scale && range ? this.scale.maxima(start, end, step, laneCount) : null;
      const maxima = localMaxima.map((value, li) => Math.max(value, shared?.[li] ?? 0));
      const totals = LANES.map((_, li) => bars.reduce((sum, b) => sum + b.values[li], 0));

      return {
         bars,
         barWidth,
         slot,
         width: Math.round(barCount * slot),
         height: activeCount * laneSize + (activeCount - 1) * LANE_GAP,
         step,
         spansDays: end - start > 24 * 3_600_000,
         maxima,
         totals,
         startX,
         streams,
      };
   });

   /** The model once there is activity to draw; `null` keeps the histogram collapsed (no data yet, or none at all). */
   public readonly chart = computed<HistogramModel | null>(() => {
      const m = this.model();
      return m && m.totals.some((total) => total > 0) ? m : null;
   });

   public readonly ariaLabel = computed(() => {
      const m = this.model();
      if (!m) {
         return 'Aktivitás';
      }
      return this.activeLanes()
         .map(({ lane, index }) => `${m.totals[index]} ${lane.label}`)
         .concat(m.streams.length ? ['volt élő közvetítés'] : [])
         .join(', ');
   });

   /** Horizontal shift from the plot's centre to the hovered bar; the tooltip is centred on the bar. */
   public readonly tipOffsetX = computed(() => {
      const h = this.hover();
      return h ? h.left - this.width() / 2 : 0;
   });

   // #endregion Public Accessors (5)

   // #region Public Methods (4)

   public barHeight(value: number, max: number, barWidth: number): number {
      if (value <= 0 || max <= 0) {
         return 0;
      }
      return Math.max(barWidth, (value / max) * this.laneSize());
   }

   public barY(value: number, max: number, barWidth: number, laneIndex: number): number {
      return this.laneTop(laneIndex) + (this.laneSize() - this.barHeight(value, max, barWidth)) / 2;
   }

   public laneCenter(laneIndex: number): number {
      return this.laneTop(laneIndex) + this.laneSize() / 2;
   }

   public onPointerMove(event: PointerEvent, m: HistogramModel) {
      const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
      const x = event.clientX - rect.left;
      const slotIndex = Math.min(m.bars.length - 1, Math.max(0, Math.floor(x / m.slot)));
      const index = m.bars.length - 1 - slotIndex;
      if (this.hover()?.index === index) {
         return;
      }
      const bar = m.bars[index];
      const center = bar.x + m.barWidth / 2;
      this.hover.set({
         index,
         left: Math.min(Math.max(center, 56), Math.max(56, m.width - 56)),
         time: this.formatSpan(bar, m),
      });
   }

   // #endregion Public Methods (4)

   // #region Private Methods (5)

   private bump(laneIndex: number) {
      const counts = this.counts();
      if (!counts) {
         return;
      }
      const bucket = floorBucket(Date.now(), this.bucketMs());
      const next = new Map(counts);
      const laneCounts = [...(next.get(bucket) ?? LANES.map(() => 0))];
      laneCounts[laneIndex] = (laneCounts[laneIndex] ?? 0) + 1;
      next.set(bucket, laneCounts);
      this.counts.set(next);
   }

   private formatSpan(bar: HistogramBar, m: HistogramModel): string {
      const pattern = m.spansDays ? 'MM.dd. HH:mm' : 'HH:mm';
      return `${format(new Date(bar.start), pattern)} – ${format(new Date(bar.end), 'HH:mm')}`;
   }

   private laneTop(laneIndex: number): number {
      return laneIndex * (this.laneSize() + LANE_GAP);
   }

   private trackLive(live: boolean) {
      if (!live && !this.wasLive) {
         return;
      }
      const now = Date.now();
      const spans = [...this.liveSpans()];
      if (this.wasLive) {
         spans[spans.length - 1] = { from: spans[spans.length - 1].from, to: now };
      } else {
         // Continue a saved window that is still open, so the marking has no hole at its end.
         const savedTo = Math.max(0, ...this.savedSpans().map((s) => s.to));
         spans.push({ from: now - savedTo <= STREAM_GAP_MS ? savedTo : now, to: now });
      }
      this.wasLive = live;
      this.liveSpans.set(spans);
   }

   private observe() {
      const intersection = new IntersectionObserver(
         (entries) => {
            if (entries.some((e) => e.isIntersecting)) {
               this.visible.set(true);
               intersection.disconnect();
            }
         },
         { root: this.appScroll.observerRoot, rootMargin: '300px' },
      );
      intersection.observe(this.host.nativeElement);

      const resize = new ResizeObserver((entries) => {
         const rect = entries[0]?.contentRect;
         this.width.set(Math.floor(rect?.width ?? 0));
         this.plotHeight.set(Math.floor(rect?.height ?? 0));
      });
      resize.observe(this.plotRef().nativeElement);

      this.destroyRef.onDestroy(() => {
         intersection.disconnect();
         resize.disconnect();
      });
   }

   private toCounts(points: ThreadStatPoint[]): Map<number, LaneCounts> {
      const map = new Map<number, LaneCounts>();
      for (const p of points) {
         const bucket = floorBucket(new Date(p.bucket).getTime(), this.bucketMs());
         if (Number.isNaN(bucket)) {
            continue;
         }
         const existing = map.get(bucket) ?? LANES.map(() => 0);
         LANES.forEach((lane, li) => (existing[li] += p[lane.key] ?? 0));
         map.set(bucket, existing);
      }
      return map;
   }

   // #endregion Private Methods (5)
}
