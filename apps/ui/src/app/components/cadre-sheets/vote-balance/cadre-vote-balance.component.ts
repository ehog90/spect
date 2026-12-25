import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { UserVoteFilter, VoteBalanceState } from '@app/types/vote.type';
import { VoteBalanceViewComponent } from '@components/vote-balance/vote-balance-view.component';
import { isVoteBalanceEmpty } from '@helpers/vote-balance.helper';
import {
   DEFAULT_VOTE_WINDOW_HOURS,
   VOTE_WINDOW_PRESETS,
   VOTE_WINDOW_STEPS,
   voteWindowLabel,
} from '@helpers/vote-window.helper';
import { VoteService } from '@services/data/vote.service';
import { catchError, map, of, scan, startWith, switchMap } from 'rxjs';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../../ui/segmented/ui-segmented.component';

const FILTER_OPTIONS: UiSegmentedOption[] = [
   { id: 'all', label: 'Mind' },
   { id: 'up', label: '▲ Upvote' },
   { id: 'down', label: '▼ Downvote' },
];
const PARTNER_LIMIT = 5;
const INITIAL_STATE: VoteBalanceState = { data: null, loading: true, failed: false };

/** The vote balance of a cadre sheet: the votes a user gave and got, one week back unless changed. */
@Component({
   selector: 'regor-cadre-vote-balance',
   templateUrl: './cadre-vote-balance.component.html',
   styleUrls: ['../../chat/blocks/votes/chat-vote-card.scss', './cadre-vote-balance.component.scss'],
   imports: [FaIconComponent, RangeSelectorComponent, UiSegmentedComponent, VoteBalanceViewComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CadreVoteBalanceComponent {
   private readonly voteService = inject(VoteService);

   public readonly userId = input.required<string>();
   /** Avatar colour of the tinted sheet. */
   public readonly accent = input<string | null>(null);
   public readonly openUser = output<string>();

   protected readonly presets = VOTE_WINDOW_PRESETS;
   protected readonly lastStep = VOTE_WINDOW_STEPS.length - 1;
   protected readonly filterOptions = FILTER_OPTIONS;
   protected readonly partnerLimit = PARTNER_LIMIT;

   protected readonly hours = signal(DEFAULT_VOTE_WINDOW_HOURS);
   protected readonly filter = signal<string>('all');
   /** Follows the thumb while dragging; the data is loaded on release. */
   private readonly draftHours = signal<number | null>(null);
   private readonly retries = signal(0);

   protected readonly step = computed(() => VOTE_WINDOW_STEPS.indexOf(this.hours()));
   protected readonly shownHours = computed(() => this.draftHours() ?? this.hours());
   protected readonly shownLabel = computed(() => voteWindowLabel(this.shownHours()));

   private readonly query = computed(() => ({
      userId: this.userId(),
      vote: this.filter() as UserVoteFilter,
      lastHours: this.hours(),
      retry: this.retries(),
   }));

   /** The previous window's data stays while the next one loads, so the section does not collapse. */
   protected readonly state = toSignal(
      toObservable(this.query).pipe(
         switchMap(({ userId, vote, lastHours }) =>
            this.voteService.getUserVoteBalance({ userId, vote, lastHours }).pipe(
               map((data): Partial<VoteBalanceState> => ({ data, loading: false })),
               catchError(() => of<Partial<VoteBalanceState>>({ data: null, loading: false, failed: true })),
               startWith<Partial<VoteBalanceState>>({ loading: true, failed: false }),
            ),
         ),
         scan((state, patch) => ({ ...state, ...patch }), INITIAL_STATE),
      ),
      { initialValue: INITIAL_STATE },
   );

   protected readonly empty = computed(() => {
      const data = this.state().data;
      return !!data && isVoteBalanceEmpty(data);
   });

   protected slide(step: number): void {
      this.draftHours.set(VOTE_WINDOW_STEPS[step]);
   }

   protected setHours(hours: number): void {
      this.draftHours.set(null);
      this.hours.set(hours);
   }

   protected setStep(step: number): void {
      this.setHours(VOTE_WINDOW_STEPS[step]);
   }

   protected retry(): void {
      this.retries.update((retries) => retries + 1);
   }
}
