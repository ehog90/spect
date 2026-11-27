import { DOCUMENT } from '@angular/common';
import {
   Component,
   DestroyRef,
   ElementRef,
   computed,
   effect,
   inject,
   input,
   linkedSignal,
   signal,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   WORD_CLOUD_DAYS_MAX,
   WORD_CLOUD_DAYS_MIN,
   CadreSheetState,
} from '@app/store/cadre-sheet/cadre-sheet.state';
import { SetCadreSheetWordCloudDays } from '@app/store/cadre-sheet/cadre-sheet.actions';
import { WordCount } from '@app/types/word-cloud.type';
import { RangeSelectorComponent } from '@components/range-selector/range-selector.component';
import { normalizeSearchText } from '@helpers/chronology.helper';
import { layoutWordCloud } from '@helpers/word-cloud-layout.helper';
import { isWordCloudMatch, topWordCounts } from '@helpers/word-cloud.helper';
import { Store } from '@ngxs/store';
import { CommentDataService } from '@services/data/comment-data.service';
import { from } from 'rxjs';
import { switchMap } from 'rxjs/operators';

const MAX_WORDS = 80;
const FONT_FAMILY = 'manrope, sans-serif';
const FONT_WEIGHT = 500;
const MEASURE_FONT_SIZE = 100;
const SECTION_PADDING_PX = 40;
const DEFAULT_WIDTH_PX = 800;
const WIDTH_STEP_PX = 40;
// The slider is logarithmic: short windows need fine steps, long ones only coarse ones.
const SLIDER_STEPS = 1000;
const SLIDER_SPAN = Math.log(WORD_CLOUD_DAYS_MAX / WORD_CLOUD_DAYS_MIN);

const daysToSlider = (days: number) =>
   Math.round((Math.log(days / WORD_CLOUD_DAYS_MIN) / SLIDER_SPAN) * SLIDER_STEPS);
// A window the chat asked for can be shorter than the slider's minimum; the API accepts down to 1 day.
const clampDays = (days: number) => Math.min(WORD_CLOUD_DAYS_MAX, Math.max(1, Math.round(days)));
const sliderToDays = (position: number) =>
   Math.round(WORD_CLOUD_DAYS_MIN * Math.exp((position / SLIDER_STEPS) * SLIDER_SPAN));

type LoadState = 'loading' | 'loaded' | 'error';

/** Loaded lazily by the cadre sheet (`@defer (on viewport)`), so it only fetches once it is scrolled into view. */
@Component({
   selector: 'regor-cadre-word-cloud',
   templateUrl: './cadre-word-cloud.component.html',
   styleUrl: './cadre-word-cloud.component.scss',
   imports: [FaIconComponent, RangeSelectorComponent],
})
export class CadreWordCloudComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly store = inject(Store);
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly document = inject(DOCUMENT);
   private readonly measureContext = this.createMeasureContext();

   public readonly userId = input.required<string>();
   /**
    * Detached use (the chat): the cloud keeps its own window, starting at `initialDays` (or the saved window when
    * null), and the slider does not change the cadre sheet's saved setting.
    */
   public readonly detached = input(false);
   public readonly initialDays = input<number | null>(null);
   public readonly hungarianStem = input(true);
   public readonly fontFamily = FONT_FAMILY;
   public readonly fontWeight = FONT_WEIGHT;
   public readonly sliderSteps = SLIDER_STEPS;

   private readonly savedDays = this.store.selectSignal(CadreSheetState.getWordCloudDays);
   private readonly ownDays = linkedSignal(() => clampDays(this.initialDays() ?? this.savedDays()));
   /** The window in use; changing it reloads the cloud. */
   public readonly days = computed(() => (this.detached() ? this.ownDays() : this.savedDays()));
   /** The window shown while the slider is being dragged, before it is saved. */
   public readonly draftDays = linkedSignal(() => this.days());
   public readonly sliderPosition = computed(() => Math.max(0, daysToSlider(this.days())));

   public readonly state = signal<LoadState>('loading');
   private readonly words = signal<WordCount[]>([]);
   private readonly retryTick = signal(0);
   // Rounded to steps, so a continuous resize does not re-run the layout on every pixel.
   private readonly hostWidth = signal(DEFAULT_WIDTH_PX);

   public readonly query = signal('');
   private readonly normalizedQuery = computed(() => normalizeSearchText(this.query().trim()));
   public readonly hasQuery = computed(() => this.normalizedQuery().length > 0);
   public readonly matchingWords = computed(() => {
      const normalizedQuery = this.normalizedQuery();
      const matches = normalizedQuery
         ? this.words().filter((word) => isWordCloudMatch(word.word, normalizedQuery))
         : [];
      return new Set(matches.map((word) => word.word));
   });
   public readonly hitCount = computed(() => this.matchingWords().size);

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
         const days = this.days();
         const stem = this.hungarianStem();
         this.retryTick();
         this.state.set('loading');
         const subscription = this.commentDataService
            .getWordCloudByUser(userId, days, stem)
            .pipe(
               // The webfont has to be loaded before measuring, otherwise the words are packed with fallback widths.
               switchMap((counts) => from(this.loadFont().then(() => counts))),
            )
            .subscribe({
               next: (counts) => {
                  this.words.set(topWordCounts(counts, MAX_WORDS));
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

   public onQuery(value: string) {
      this.query.set(value);
   }

   public onSliderDirty(position: number) {
      this.draftDays.set(sliderToDays(position));
   }

   /** Saves the window once the slider is released, so dragging does not fire a request per step. */
   public onSliderCommit(position: number) {
      const days = sliderToDays(position);
      if (this.detached()) {
         this.ownDays.set(days);
      } else {
         this.store.dispatch(new SetCadreSheetWordCloudDays(days));
      }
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
