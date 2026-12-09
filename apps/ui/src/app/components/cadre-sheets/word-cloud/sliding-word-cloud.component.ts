import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { RangeSelectorComponent } from '@components/range-selector/range-selector.component';
import { SlidingWordCounts, WORD_CLOUD_MAX_WORDS } from '@helpers/word-cloud.helper';
import { CommentDataService } from '@services/data/comment-data.service';
import { WORD_CLOUD_MOVE_MS, WordCloudViewComponent } from './word-cloud-view.component';
import { GifQuality } from '@app/types/gif.type';
import { GifRecorderClient } from './gif-recorder.client';

/** The window length when the chat named none, as in the API. */
const DEFAULT_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Time per day at 1×. */
const BASE_STEP_MS = 900;
const MIN_SPEED = 0.5;
const MAX_SPEED = 10;
/** Quick picks next to the slider. */
const SPEED_PRESETS = [1, 2, 5, 10];
const DEFAULT_SPEED = 1;
const GIF_END_HOLD_MS = 1200;
const GIF_QUALITY_KEY = 'regor.wordCloud.gifQuality';

/** The matrix: any size with any frame rate. */
const GIF_SIZES = [360, 480, 640, 960, 1280, 1600, 1920];
const GIF_FPS = [5, 8, 10, 12, 15, 20, 25, 30];
const DEFAULT_GIF: GifQuality = { maxWidth: 640, fps: 20, levels: 64 };
/**
 * A rough guess: an LZW-compressed frame of words on a flat background takes about this many bytes per pixel, more
 * with more gray levels. Real sizes vary with the words and how much of the picture changes.
 */
const GIF_BYTES_PER_PIXEL_BASE = 0.03;
const GIF_BYTES_PER_PIXEL_RANGE = 0.05;
const formatBytes = (bytes: number) =>
   bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))}k` : `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)}M`;
const gifLevels = (width: number) => (width <= 480 ? 32 : width <= 640 ? 64 : 256);

/** The slider is logarithmic, so the slow end has as much room as the fast one. */
const speedToSlider = (speed: number) => Math.log(speed / MIN_SPEED) / Math.log(MAX_SPEED / MIN_SPEED);
const sliderToSpeed = (value: number) => {
   const speed = MIN_SPEED * Math.pow(MAX_SPEED / MIN_SPEED, value);
   return Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed < 2 ? Math.round(speed * 20) / 20 : Math.round(speed * 10) / 10));
};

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
   imports: [DecimalPipe, FaIconComponent, RangeSelectorComponent, WordCloudViewComponent],
   host: { '(document:click)': 'onDocumentClick($event)', '(document:keydown.escape)': 'closeMenus()' },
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
      return timeline ? timeline.counts.top(this.offset(), WORD_CLOUD_MAX_WORDS) : null;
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
   public readonly speedPresets = SPEED_PRESETS;
   public readonly gifSizes = GIF_SIZES;
   public readonly gifFps = GIF_FPS;
   /** Estimated file size in bytes for each size (row) and frame rate (column), at the current speed. */
   public readonly gifEstimates = computed(() => {
      const view = this.view();
      const seconds = (this.maxOffset() * this.stepMs()) / 1000 + 1;
      return GIF_SIZES.map((size) => {
         const frame = view?.frameSizeAt(size) ?? { width: size, height: Math.round(size * 0.65) };
         const bytesPerPixel = GIF_BYTES_PER_PIXEL_BASE + (GIF_BYTES_PER_PIXEL_RANGE * gifLevels(size)) / 256;
         return GIF_FPS.map((fps) => Math.round(frame.width * frame.height * bytesPerPixel * seconds * fps));
      });
   });
   public readonly gifEstimateLabel = (bytes: number) => formatBytes(bytes);
   public readonly selectedEstimate = computed(() => {
      const row = GIF_SIZES.indexOf(this.quality().maxWidth);
      const column = GIF_FPS.indexOf(this.quality().fps);
      return row < 0 || column < 0 ? null : this.gifEstimates()[row][column];
   });
   /** Same as the loading placeholder (26rem), so the cloud keeps one height while it plays or slides. */
   public readonly cloudHeight = 416;
   public readonly speed = signal(DEFAULT_SPEED);
   public readonly speedSlider = computed(() => speedToSlider(this.speed()));
   private readonly stepMs = computed(() => Math.round(BASE_STEP_MS / this.speed()));
   public readonly speedMenuOpen = signal(false);
   public readonly gifMenuOpen = signal(false);
   public readonly quality = signal<GifQuality>(this.readQuality());
   public readonly exportStage = signal<'recording' | 'encoding'>('recording');
   public readonly exporting = signal(false);
   public readonly exportProgress = signal(0);
   private readonly view = viewChild(WordCloudViewComponent);
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private exportToken = 0;
   public readonly moveMs = computed(() =>
      this.playing() ? Math.round(this.stepMs() * PLAY_MOVE_OVERLAP) : WORD_CLOUD_MOVE_MS,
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
      this.exportToken++;
      this.exporting.set(false);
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

   public setSpeed(speed: number) {
      this.speed.set(Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed)));
      if (this.playing()) {
         this.startTimer();
      }
   }

   public onSpeedSlider(value: string) {
      this.setSpeed(sliderToSpeed(Number(value)));
   }

   public setQuality(maxWidth: number, fps: number) {
      const quality = { maxWidth, fps, levels: gifLevels(maxWidth) };
      this.quality.set(quality);
      try {
         localStorage.setItem(GIF_QUALITY_KEY, JSON.stringify({ maxWidth, fps }));
      } catch {
         // Not remembered when storage is blocked.
      }
   }

   public toggleSpeedMenu() {
      this.gifMenuOpen.set(false);
      this.speedMenuOpen.update((open) => !open);
   }

   public toggleGifMenu() {
      this.speedMenuOpen.set(false);
      this.gifMenuOpen.update((open) => !open);
   }

   public closeMenus() {
      this.speedMenuOpen.set(false);
      this.gifMenuOpen.set(false);
   }

   public onDocumentClick(event: Event) {
      if (!(event.target as Element | null)?.closest?.('.swc-popover-wrap')) {
         this.closeMenus();
      }
   }

   private readQuality(): GifQuality {
      try {
         const stored = JSON.parse(localStorage.getItem(GIF_QUALITY_KEY) ?? 'null') as Partial<GifQuality> | null;
         if (stored && GIF_SIZES.includes(stored.maxWidth ?? 0) && GIF_FPS.includes(stored.fps ?? 0)) {
            return { maxWidth: stored.maxWidth!, fps: stored.fps!, levels: gifLevels(stored.maxWidth!) };
         }
      } catch {
         // Falls back to the default.
      }
      return DEFAULT_GIF;
   }

   /** Plays the whole range once at the chosen speed, recording what is drawn, and downloads it as a GIF. */
   public async exportGif() {
      const view = this.view();
      if (this.exporting() || !view || this.maxOffset() === 0) {
         return;
      }
      const token = ++this.exportToken;
      const quality = this.quality();
      this.closeMenus();
      this.pause();
      this.exporting.set(true);
      this.exportStage.set('recording');
      this.exportProgress.set(0);
      await view.prepareCapture();
      let recorder: GifRecorderClient | null = null;
      let size: { width: number; height: number } | null = null;
      const record = () => {
         const captured = view.captureFrame(quality.maxWidth, this.windowLabel());
         if (!captured) {
            return;
         }
         if (!recorder) {
            size = { width: captured.width, height: captured.height };
            recorder = new GifRecorderClient({
               width: captured.width,
               height: captured.height,
               background: captured.background,
               foreground: captured.foreground,
               levels: quality.levels,
            });
         } else if (captured.width !== size?.width || captured.height !== size?.height) {
            return;
         }
         recorder.add(captured.rgba, performance.now());
      };
      const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
      try {
         this.offset.set(this.maxOffset());
         // Let the cloud settle at the oldest window before the recording starts.
         await wait(WORD_CLOUD_MOVE_MS + 200);
         if (token !== this.exportToken) {
            return;
         }
         this.play();
         record();
         while (this.playing() && token === this.exportToken) {
            await wait(Math.round(1000 / quality.fps));
            record();
            this.exportProgress.set(1 - this.offset() / this.maxOffset());
         }
         if (token !== this.exportToken) {
            return;
         }
         await wait(this.moveMs() + 100);
         record();
         const endTime = performance.now();
         if (recorder) {
            this.exportStage.set('encoding');
            const blob = await (recorder as GifRecorderClient).finish(endTime, GIF_END_HOLD_MS);
            if (token === this.exportToken) {
               this.download(blob);
            }
         }
      } catch {
         // Nothing to download; the button is available again.
      } finally {
         (recorder as GifRecorderClient | null)?.dispose();
         if (token === this.exportToken) {
            this.exporting.set(false);
         }
      }
   }

   private download(blob: Blob) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `szofelho-${new Date().toISOString().slice(0, 10)}.gif`;
      this.host.nativeElement.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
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
      }, this.stepMs());
   }

   private stopTimer() {
      if (this.playTimer !== null) {
         clearInterval(this.playTimer);
         this.playTimer = null;
      }
   }
}
