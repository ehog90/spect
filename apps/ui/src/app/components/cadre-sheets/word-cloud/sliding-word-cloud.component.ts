import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RangeSelectorComponent } from '@components/range-selector/range-selector.component';
import { SlidingWordCounts, WORD_CLOUD_MAX_WORDS, topWordCounts } from '@helpers/word-cloud.helper';
import { CommentDataService } from '@services/data/comment-data.service';
import { WORD_CLOUD_MOVE_MS, WordCloudViewComponent } from './word-cloud-view.component';

/** The window length when the chat named none, as in the API. */
const DEFAULT_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Time per day while playing, by speed. */
const SPEEDS = [
   { label: '1×', stepMs: 900 },
   { label: '2×', stepMs: 450 },
   { label: '4×', stepMs: 225 },
] as const;

/**
 * While playing, a move lasts a bit longer than a step, so the next step always takes over a move still under way
 * and the words glide on without stopping between days.
 */
const PLAY_MOVE_OVERLAP = 1.15;

type LoadState = 'loading' | 'loaded' | 'error';

const clampDays = (days: number) => Math.min(365, Math.max(1, Math.round(days)));

/**
 * A word cloud whose window can be slid back in time day by day, by dragging or by playing it towards today. The
 * whole range comes in one request (the cloud of today plus one diff per day), so sliding needs no further loading.
 */
@Component({
   selector: 'regor-sliding-word-cloud',
   templateUrl: './sliding-word-cloud.component.html',
   styleUrl: './sliding-word-cloud.component.scss',
   imports: [FaIconComponent, RangeSelectorComponent, WordCloudViewComponent],
})
export class SlidingWordCloudComponent {
   private readonly commentDataService = inject(CommentDataService);

   public readonly userId = input.required<string>();
   /** Window length; the API's default when null. */
   public readonly days = input<number | null>(null);
   /** How far back the window may slide; the most the API allows when null. */
   public readonly maxOffsetDays = input<number | null>(null);
   public readonly hungarianStem = input(true);

   public readonly windowDays = computed(() => clampDays(this.days() ?? DEFAULT_DAYS));
   public readonly state = signal<LoadState>('loading');
   private readonly timeline = signal<{ counts: SlidingWordCounts; windowEnd: number } | null>(null);
   private readonly retryTick = signal(0);

   public readonly maxOffset = computed(() => this.timeline()?.counts.maxOffset ?? 0);
   /** Days the window is slid back from today. */
   public readonly offset = signal(0);
   /** The slider runs from the oldest window on the left to today's on the right. */
   public readonly sliderValue = computed(() => this.maxOffset() - this.offset());

   public readonly words = computed(() => {
      const timeline = this.timeline();
      return timeline ? topWordCounts(timeline.counts.at(this.offset()), WORD_CLOUD_MAX_WORDS) : null;
   });

   /** The days in the window, e.g. "nov. 19. – nov. 23.", with the year when it is not this year. */
   public readonly windowLabel = computed(() => {
      const timeline = this.timeline();
      if (!timeline) {
         return `elmúlt ${this.windowDays()} nap`;
      }
      const lastDay = new Date(timeline.windowEnd - (this.offset() + 1) * DAY_MS);
      const firstDay = new Date(timeline.windowEnd - (this.offset() + this.windowDays()) * DAY_MS);
      const format = (date: Date) =>
         date.toLocaleDateString('hu-HU', {
            timeZone: 'UTC',
            month: 'short',
            day: 'numeric',
            ...(date.getUTCFullYear() !== new Date().getUTCFullYear() ? { year: 'numeric' } : {}),
         });
      return firstDay.getTime() === lastDay.getTime()
         ? format(lastDay)
         : `${format(firstDay)} – ${format(lastDay)}`;
   });
   public readonly offsetLabel = computed(() => (this.offset() === 0 ? 'ma' : `${this.offset()} napja`));

   public readonly playing = signal(false);
   public readonly speeds = SPEEDS;
   /** Same as the loading placeholder (26rem), so the cloud keeps one height while it plays or slides. */
   public readonly cloudHeight = 416;
   public readonly speedIndex = signal(0);
   public readonly moveMs = computed(() =>
      this.playing() ? Math.round(SPEEDS[this.speedIndex()].stepMs * PLAY_MOVE_OVERLAP) : WORD_CLOUD_MOVE_MS,
   );
   private playTimer: ReturnType<typeof setInterval> | null = null;

   constructor() {
      inject(DestroyRef).onDestroy(() => this.stopTimer());

      effect((onCleanup) => {
         const userId = this.userId();
         const days = this.windowDays();
         const maxOffsetDays = this.maxOffsetDays();
         const stem = this.hungarianStem();
         this.retryTick();
         this.state.set('loading');
         this.pause();
         const subscription = this.commentDataService
            .getSlidingWordCloudByUser(
               userId,
               days,
               maxOffsetDays === null ? null : Math.min(365 - days, Math.max(0, maxOffsetDays)),
               stem,
            )
            .subscribe({
               next: (cloud) => {
                  this.timeline.set({
                     counts: new SlidingWordCounts(cloud),
                     windowEnd: new Date(cloud.windowEnd).getTime(),
                  });
                  this.offset.set(0);
                  this.state.set('loaded');
               },
               error: () => this.state.set('error'),
            });
         onCleanup(() => subscription.unsubscribe());
      });
   }

   public retry() {
      this.retryTick.update((tick) => tick + 1);
   }

   /** Dragging takes over from playing. */
   public onSlide(value: number) {
      this.pause();
      this.offset.set(this.maxOffset() - value);
   }

   public togglePlay() {
      if (this.playing()) {
         this.pause();
      } else {
         this.play();
      }
   }

   public cycleSpeed() {
      this.speedIndex.update((index) => (index + 1) % SPEEDS.length);
      if (this.playing()) {
         this.startTimer();
      }
   }

   /** Plays towards today; from today it starts over at the oldest window. */
   private play() {
      if (this.maxOffset() === 0) {
         return;
      }
      if (this.offset() === 0) {
         this.offset.set(this.maxOffset());
      }
      this.playing.set(true);
      this.startTimer();
   }

   private pause() {
      this.playing.set(false);
      this.stopTimer();
   }

   private startTimer() {
      this.stopTimer();
      this.playTimer = setInterval(() => {
         const next = this.offset() - 1;
         this.offset.set(Math.max(0, next));
         if (next <= 0) {
            this.pause();
         }
      }, SPEEDS[this.speedIndex()].stepMs);
   }

   private stopTimer() {
      if (this.playTimer !== null) {
         clearInterval(this.playTimer);
         this.playTimer = null;
      }
   }
}
