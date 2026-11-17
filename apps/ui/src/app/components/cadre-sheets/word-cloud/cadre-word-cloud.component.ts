import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { WordCount } from '@app/types/word-cloud.type';
import { layoutWordCloud } from '@helpers/word-cloud-layout.helper';
import { countWords } from '@helpers/word-cloud.helper';
import { CommentDataService } from '@services/data/comment-data.service';
import { from } from 'rxjs';
import { switchMap, toArray } from 'rxjs/operators';

const WINDOW_DAYS = 30;
const MAX_WORDS = 80;
const FONT_FAMILY = 'manrope, sans-serif';
const FONT_WEIGHT = 500;
const MEASURE_FONT_SIZE = 100;
const SECTION_PADDING_PX = 40;
const DEFAULT_WIDTH_PX = 800;
const WIDTH_STEP_PX = 40;

type LoadState = 'loading' | 'loaded' | 'error';

/** Loaded lazily by the cadre sheet (`@defer (on viewport)`), so it only fetches once it is scrolled into view. */
@Component({
   selector: 'regor-cadre-word-cloud',
   templateUrl: './cadre-word-cloud.component.html',
   styleUrl: './cadre-word-cloud.component.scss',
   imports: [FaIconComponent],
})
export class CadreWordCloudComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly document = inject(DOCUMENT);
   private readonly measureContext = this.createMeasureContext();

   public readonly userId = input.required<string>();
   public readonly windowDays = WINDOW_DAYS;
   public readonly fontFamily = FONT_FAMILY;
   public readonly fontWeight = FONT_WEIGHT;

   public readonly state = signal<LoadState>('loading');
   private readonly words = signal<WordCount[]>([]);
   private readonly retryTick = signal(0);
   // Rounded to steps, so a continuous resize does not re-run the layout on every pixel.
   private readonly hostWidth = signal(DEFAULT_WIDTH_PX);

   public readonly cloud = computed(() => {
      const maxWidth = Math.max(this.hostWidth() - SECTION_PADDING_PX, 240);
      return layoutWordCloud(this.words(), {
         measure: (text) => this.measureText(text),
         maxWidth,
         minFontSize: Math.min(Math.max(maxWidth * 0.016, 11), 15),
         maxFontSize: Math.min(Math.max(maxWidth * 0.15, 40), 130),
      });
   });

   constructor() {
      const observer = new ResizeObserver(([entry]) => {
         const width = Math.round(entry.contentRect.width / WIDTH_STEP_PX) * WIDTH_STEP_PX;
         if (width > 0) {
            this.hostWidth.set(width);
         }
      });
      observer.observe(this.host.nativeElement);
      inject(DestroyRef).onDestroy(() => observer.disconnect());

      effect((onCleanup) => {
         const userId = this.userId();
         this.retryTick();
         this.state.set('loading');
         const subscription = this.commentDataService
            .getLastCommentsByUserEventStream(userId, WINDOW_DAYS)
            .pipe(
               toArray(),
               // The webfont has to be loaded before measuring, otherwise the words are packed with fallback widths.
               switchMap((comments) => from(this.loadFont().then(() => comments))),
            )
            .subscribe({
               next: (comments) => {
                  this.words.set(
                     countWords(
                        comments.map((comment) => comment.commentBody.message.raw),
                        MAX_WORDS,
                     ),
                  );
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

   private createMeasureContext() {
      const context = this.document.createElement('canvas').getContext('2d');
      if (context) {
         context.font = `${FONT_WEIGHT} ${MEASURE_FONT_SIZE}px ${FONT_FAMILY}`;
      }
      return context;
   }

   private loadFont(): Promise<unknown> {
      return (
         this.document.fonts
            ?.load(`${FONT_WEIGHT} ${MEASURE_FONT_SIZE}px ${FONT_FAMILY}`)
            .catch(() => undefined) ?? Promise.resolve()
      );
   }

   private measureText(text: string): number {
      const width = this.measureContext?.measureText(text).width ?? text.length * MEASURE_FONT_SIZE * 0.5;
      return width / MEASURE_FONT_SIZE;
   }
}
