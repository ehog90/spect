import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   WORD_CLOUD_DAYS_MAX,
   WORD_CLOUD_DAYS_MIN,
   CadreSheetState,
} from '@app/store/cadre-sheet/cadre-sheet.state';
import { SetCadreSheetWordCloudDays } from '@app/store/cadre-sheet/cadre-sheet.actions';
import { WordCount } from '@app/types/word-cloud.type';
import { RangeSelectorComponent } from '@components/range-selector/range-selector.component';
import { WORD_CLOUD_MAX_WORDS, topWordCounts } from '@helpers/word-cloud.helper';
import { Store } from '@ngxs/store';
import { CommentDataService } from '@services/data/comment-data.service';
import { WordCloudViewComponent } from './word-cloud-view.component';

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
   imports: [FaIconComponent, RangeSelectorComponent, WordCloudViewComponent],
})
export class CadreWordCloudComponent {
   private readonly commentDataService = inject(CommentDataService);
   private readonly store = inject(Store);

   public readonly userId = input.required<string>();
   /**
    * Detached use (the chat): the cloud keeps its own window, starting at `initialDays` (or the saved window when
    * null), and the slider does not change the cadre sheet's saved setting.
    */
   public readonly detached = input(false);
   public readonly initialDays = input<number | null>(null);
   public readonly hungarianStem = input(true);
   public readonly sliderSteps = SLIDER_STEPS;

   private readonly savedDays = this.store.selectSignal(CadreSheetState.getWordCloudDays);
   private readonly ownDays = linkedSignal(() => clampDays(this.initialDays() ?? this.savedDays()));
   /** The window in use; changing it reloads the cloud. */
   public readonly days = computed(() => (this.detached() ? this.ownDays() : this.savedDays()));
   /** The window shown while the slider is being dragged, before it is saved. */
   public readonly draftDays = linkedSignal(() => this.days());
   public readonly sliderPosition = computed(() => Math.max(0, daysToSlider(this.days())));

   public readonly state = signal<LoadState>('loading');
   /** The last loaded words; kept while the next window loads, so the cloud can animate into the new one. */
   public readonly words = signal<WordCount[] | null>(null);
   private readonly retryTick = signal(0);

   constructor() {
      effect((onCleanup) => {
         const userId = this.userId();
         const days = this.days();
         const stem = this.hungarianStem();
         this.retryTick();
         this.state.set('loading');
         const subscription = this.commentDataService.getWordCloudByUser(userId, days, stem).subscribe({
            next: (counts) => {
               this.words.set(topWordCounts(counts, WORD_CLOUD_MAX_WORDS));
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
}
