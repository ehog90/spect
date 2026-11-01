import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   afterNextRender,
   computed,
   effect,
   inject,
   input,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IActivityRange, IThreadStatPoint, IVisualData } from '@app/interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { ThreadDataService } from '@services/data/thread-data.service';
import { LiveDataService } from '@services/live-data.service';
import { format } from 'date-fns';
import { Subject, interval } from 'rxjs';
import { debounceTime, filter, switchMap } from 'rxjs/operators';
import { ForumColoringDirective } from '../../../directives/forum-coloring.directive';
import { CdkConnectedOverlay, ConnectedPosition } from '@angular/cdk/overlay';
import { ActivityLaneCounts, ActivityScaleService } from './activity-scale.service';

/** Backend bucket resolution. */
const BUCKET_MS = 10 * 60 * 1000;
/** Quiet time after the last live tick before the stats are reloaded from the backend. */
const LIVE_RELOAD_DEBOUNCE_MS = 2_000;
/** How often the axis end follows the clock. */
const CLOCK_TICK_MS = 60_000;
let instanceSequence = 0;

/** Lane height bounds; lanes grow with the plot on large screens. */
const MIN_LANE_HEIGHT = 14;
const MAX_LANE_HEIGHT = 30;
const LANE_GAP = 4;
/** Horizontal room one bucket may take when there is plenty of space (bar + gap). Keeps sparse data compact. */
const MAX_SLOT = 9;
/** Below this per-bucket width adjacent buckets are merged into coarser bars. */
const MIN_SLOT = 4;
const BAR_RATIO = 0.64;
const MIN_BAR_WIDTH = 2;

interface HistogramLane {
   key: 'comments' | 'votes';
   icon: IconProp;
   label: string;
}

interface HistogramBar {
   x: number;
   start: number;
   end: number;
   /** One value per lane, in `LANES` order. */
   values: number[];
}

interface HistogramModel {
   bars: HistogramBar[];
   barWidth: number;
   slot: number;
   width: number;
   height: number;
   /** Time span of one bar in ms (a multiple of `BUCKET_MS`). */
   step: number;
   spansDays: boolean;
   maxima: number[];
   totals: number[];
}

interface HistogramHover {
   index: number;
   left: number;
   time: string;
}

type LaneCounts = ActivityLaneCounts;

const LANES: HistogramLane[] = [
   { key: 'comments', icon: 'comment', label: 'komment' },
   { key: 'votes', icon: 'thumbs-up', label: 'szavazat' },
];

const floorBucket = (t: number) => Math.floor(t / BUCKET_MS) * BUCKET_MS;

/** Tooltip sits above the plot; it flips below when there is no room. */
const TIP_POSITIONS: ConnectedPosition[] = [
   { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -8 },
   { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 8 },
];

/**
 * Compact activity histogram of a thread: one swim lane per metric (comments, votes) over a shared time axis,
 * built from the backend's 10-minute buckets. Bars are vertically centred in their lane so the shape reads like
 * a waveform; empty buckets are drawn as faint dots so gaps stay visible.
 *
 * - `range` fixes the axis (used on the main screen so every card lines up); without it the thread's own
 *   first/last bucket is used.
 * - Width follows the container; when the buckets would get thinner than `MIN_SLOT` px they are merged
 *   into coarser bars, and when there is more room than `MAX_SLOT` px per bucket the chart stops growing.
 * - Stats are fetched lazily when the host scrolls near the viewport, and live tick events bump the
 *   current bucket in place.
 */
@Component({
   selector: 'regor-thread-activity-histogram',
   template: `
      <div class="tah" [class.tah-has-hover]="hover() !== null" [style.--tah-lane]="laneSize() + 'px'">
         <div class="tah-rails" aria-hidden="true">
            @for (lane of lanes; track lane.key) {
               <span class="tah-rail" [title]="lane.label">
                  <fa-icon [icon]="lane.icon" />
               </span>
            }
         </div>

         <div class="tah-plot" #plot>
            @if (model(); as m) {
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
                        @for (lane of lanes; track lane.key; let li = $index) {
                           @if (bar.values[li] > 0) {
                              <rect
                                 [class]="'tah-bar tah-lane-' + lane.key"
                                 [attr.x]="bar.x"
                                 [attr.y]="barY(bar.values[li], m.maxima[li], m.barWidth, li)"
                                 [attr.width]="m.barWidth"
                                 [attr.height]="barHeight(bar.values[li], m.maxima[li], m.barWidth)"
                                 [attr.rx]="m.barWidth / 2"
                              />
                           } @else {
                              <circle
                                 class="tah-dot"
                                 [attr.cx]="bar.x + m.barWidth / 2"
                                 [attr.cy]="laneCenter(li)"
                                 [attr.r]="Math.min(1.1, m.barWidth / 4)"
                              />
                           }
                        }
                     </g>
                  }
               </svg>
            } @else if (counts() === null) {
               <div class="tah-skeleton" aria-hidden="true"></div>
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
               @if (model(); as m) {
                  <div class="tah-tip" regorForumColoring [visualData]="visualData()">
                     <div class="tah-tip-time">{{ h.time }}</div>
                     @for (lane of lanes; track lane.key; let li = $index) {
                        <div class="tah-tip-row">
                           <fa-icon [icon]="lane.icon" />
                           <b>{{ m.bars[h.index].values[li] }}</b>
                           <span>{{ lane.label }}</span>
                        </div>
                     }
                  </div>
               }
            }
         </ng-template>

         <div class="tah-totals" aria-hidden="true">
            @for (lane of lanes; track lane.key; let li = $index) {
               <span class="tah-total">{{ model()?.totals?.[li] ?? '' }}</span>
            }
         </div>
      </div>
   `,
   styleUrls: ['./thread-activity-histogram.component.scss'],
   changeDetection: ChangeDetectionStrategy.OnPush,
   host: {
      '[class.tah-empty]': 'isEmpty()',
   },
   imports: [CdkConnectedOverlay, FaIconComponent, ForumColoringDirective],
})
export class ThreadActivityHistogramComponent {
   private readonly destroyRef = inject(DestroyRef);
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly liveDataService = inject(LiveDataService);
   private readonly threadDataService = inject(ThreadDataService);

   readonly plotRef = viewChild.required<ElementRef<HTMLDivElement>>('plot');

   private readonly visible = signal(false);
   private readonly width = signal(0);
   private readonly plotHeight = signal(0);
   private readonly now = signal(Date.now());
   private readonly loads = new Subject<boolean>();
   private readonly refreshes = new Subject<void>();
   private readonly reportId = `histogram-${++instanceSequence}`;
   private readonly scale = inject(ActivityScaleService, { optional: true });

   // #region Properties (7)

   public readonly threadId = input.required<string>();
   /** Fixed axis; `null` means "fit the thread's own data". */
   public readonly range = input<IActivityRange | null>(null);
   /** Forum colours for the tooltip; the tooltip stays unstyled until these arrive. */
   public readonly visualData = input<IVisualData | undefined>(undefined);

   /** Bucket start (ms) → counts per lane. `null` until the first response arrives. */
   public readonly counts = signal<Map<number, LaneCounts> | null>(null);
   public readonly hover = signal<HistogramHover | null>(null);
   public readonly lanes = LANES;
   public readonly positions = TIP_POSITIONS;
   public readonly Math = Math;

   // #endregion Properties (7)

   // #region Constructors (1)

   constructor() {
      afterNextRender(() => this.observe());

      effect(() => {
         const request = { visible: this.visible(), threadId: this.threadId(), hours: this.hours() };
         if (request.visible) {
            untracked(() => this.loads.next(true));
         }
      });

      this.loads
         .pipe(
            switchMap((reset) => {
               if (reset) {
                  this.counts.set(null);
               }
               return this.threadDataService.getThreadStats(this.threadId(), this.hours());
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
            this.bump(e.eventType === 'COMMENT' ? 0 : 1);
            this.refreshes.next();
         });

      interval(CLOCK_TICK_MS)
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.now.set(Date.now()));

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

   /** Lane height that fills the measured plot; the plot's own height is responsive in CSS. */
   public readonly laneSize = computed(() => {
      const fit = Math.floor((this.plotHeight() - LANE_GAP * (LANES.length - 1)) / LANES.length);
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

      let start: number;
      let end: number;
      if (range) {
         start = floorBucket(range.start.getTime());
         end = Math.max(floorBucket(range.end.getTime()), floorBucket(this.now())) + BUCKET_MS;
      } else {
         if (counts.size === 0) {
            return null;
         }
         const keys = [...counts.keys()];
         start = Math.min(...keys);
         end = Math.max(...keys) + BUCKET_MS;
      }

      const rawCount = Math.max(1, Math.round((end - start) / BUCKET_MS));
      const merge = Math.max(1, Math.ceil((rawCount * MIN_SLOT) / width));
      const barCount = Math.ceil(rawCount / merge);
      const slot = Math.min(MAX_SLOT, width / barCount);
      const barWidth = Math.max(MIN_BAR_WIDTH, slot * BAR_RATIO);
      const step = merge * BUCKET_MS;
      const laneCount = LANES.length;

      const bars: HistogramBar[] = Array.from({ length: barCount }, (_, i) => {
         const barStart = start + i * step;
         // Newest bucket goes leftmost: chronological index i is drawn at slot (barCount - 1 - i).
         return {
            x: (barCount - 1 - i) * slot + (slot - barWidth) / 2,
            start: barStart,
            end: Math.min(barStart + step, end),
            values: new Array<number>(laneCount).fill(0),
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

      const localMaxima = LANES.map((_, li) => Math.max(0, ...bars.map((b) => b.values[li])));
      const shared = this.scale && range ? this.scale.maxima(start, end, step, laneCount) : null;
      const maxima = localMaxima.map((value, li) => Math.max(value, shared?.[li] ?? 0));
      const totals = LANES.map((_, li) => bars.reduce((sum, b) => sum + b.values[li], 0));

      return {
         bars,
         barWidth,
         slot,
         width: Math.round(barCount * slot),
         height: laneCount * laneSize + (laneCount - 1) * LANE_GAP,
         step,
         spansDays: end - start > 24 * 3_600_000,
         maxima,
         totals,
      };
   });

   /** Nothing to show and no fixed axis to honour: collapse the host so the card does not keep an empty row. */
   public readonly isEmpty = computed(() => {
      const counts = this.counts();
      return counts !== null && counts.size === 0 && this.range() === null;
   });

   public readonly ariaLabel = computed(() => {
      const m = this.model();
      if (!m) {
         return 'Aktivitás';
      }
      return LANES.map((lane, li) => `${m.totals[li]} ${lane.label}`).join(', ');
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
      const bucket = floorBucket(Date.now());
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

   private observe() {
      const intersection = new IntersectionObserver(
         (entries) => {
            if (entries.some((e) => e.isIntersecting)) {
               this.visible.set(true);
               intersection.disconnect();
            }
         },
         { rootMargin: '300px' },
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

   private toCounts(points: IThreadStatPoint[]): Map<number, LaneCounts> {
      const map = new Map<number, LaneCounts>();
      for (const p of points) {
         const bucket = floorBucket(new Date(p.bucket).getTime());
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
