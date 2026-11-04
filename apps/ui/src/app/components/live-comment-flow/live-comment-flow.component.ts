import {
   Component,
   DestroyRef,
   OnDestroy,
   OnInit,
   computed,
   effect,
   inject,
   model,
   signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { distinctUntilChanged } from 'rxjs/operators';

import { Comment } from '@app/types/comment.type';
import { EventType, LiveCommentEvent } from '@app/types/live.type';
import { Vote } from '@app/types/vote.type';
import { LiveDataService } from './../../services/live-data.service';
import { Store } from '@ngxs/store';
import { CommentComponent } from '../comment/comment.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';
import { UiButtonComponent } from '../ui/button/ui-button.component';
import { InputThrottleDirective } from '../../directives/input-throttle.directive';
import { VoteEventComponent } from './vote-event/vote-event.component';

type VoteFlowItem = {
   readonly id: number;
   readonly userId: string | null;
   readonly direction: 'up' | 'down';
};

const MAX_EVENTS = 250;
const MAX_FLOW_ITEMS = 20;
const VOTE_FLOW_ANIMATION = 'vote-float';

@Component({
   selector: 'regor-live-comment-flow',
   template: `
      <div class="lcf">
         <div class="lcf-header">
            <h2 class="lcf-title">Kommentek élőben</h2>
            <div class="lcf-controls">
               <div class="lcf-segment">
                  <regor-ui-button
                     [icon]="['fas', 'comments']"
                     [active]="commentsOn()"
                     (click)="toggleEvent('comment')"
                     >Kommentek</regor-ui-button
                  >
                  <regor-ui-button
                     [icon]="['fas', 'thumbs-up']"
                     [active]="votesOn()"
                     (click)="toggleEvent('vote')"
                     >Értékelések</regor-ui-button
                  >
               </div>
            </div>
         </div>

         <div class="lcf-panel">
            <div class="lcf-search">
               <span class="lcf-search-icon">
                  <fa-icon [icon]="['fas', 'filter']" />
               </span>
               <input
                  type="search"
                  [value]="filter()"
                  regorInputThrottle
                  (valueChanged)="onFilterChanged($event)"
                  class="lcf-search-input"
                  placeholder="Szűrés"
               />
               @if (filter()) {
                  <button
                     type="button"
                     class="lcf-search-clear"
                     (click)="onClearFilter()"
                     aria-label="Szűrés törlése"
                  >
                     <fa-icon [icon]="['fas', 'broom']" />
                  </button>
               }
            </div>

            @if (events().length === 0) {
               <div class="lcf-empty">
                  <fa-icon [icon]="['fas', 'satellite-dish']" />
                  <span>Várakozás élő eseményekre…</span>
               </div>
            }

            <div class="lcf-list">
               @for (event of displayedEvents(); track event) {
                  <div class="event-row">
                     @if (isVote(event.type, event.event)) {
                        <regor-vote-event [vote]="event.event" />
                     }
                     @if (isComment(event.type, event.event)) {
                        <regor-comment [comment]="event.event" [highlights]="[filter()]" />
                     }
                  </div>
               }
            </div>
         </div>
      </div>

      <div class="vote-flow" aria-hidden="true">
         @for (item of voteFlow(); track item.id) {
            <div
               class="vote-flow-item"
               [class.vote-down]="item.direction === 'down'"
               (animationend)="removeFlowItem(item.id, $event)"
            >
               <span class="vote-flow-icon">
                  <fa-icon [icon]="['fas', item.direction === 'up' ? 'thumbs-up' : 'thumbs-down']" />
               </span>
               @if (item.userId) {
                  <regor-user-badge [userId]="item.userId" [removeEnabled]="false" />
               }
            </div>
         }
      </div>
   `,
   styleUrls: ['./live-comment-flow.component.scss'],
   imports: [
      CommentComponent,
      UserBadgeComponent,
      FaIconComponent,
      UiButtonComponent,
      InputThrottleDirective,
      VoteEventComponent,
   ],
})
export class LiveCommentFlowComponent implements OnInit, OnDestroy {
   private readonly liveDataService = inject(LiveDataService);
   private readonly destroyRef = inject(DestroyRef);
   private readonly store = inject(Store);

   // #region Properties (5)

   public readonly events = signal<LiveCommentEvent[]>([]);
   public readonly displayedEventTypes = signal<EventType[]>(['vote', 'comment']);
   public readonly filter = model('');
   public readonly voteFlow = signal<VoteFlowItem[]>([]);

   private nextFlowId = 0;

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor() {
      // Typing a filter narrows the stream to comments only.
      effect(() => {
         if (this.filter()) {
            this.disableEvent('vote');
         }
      });
   }

   // #endregion Constructors (1)

   // #region Public Accessors (3)

   public readonly commentsOn = computed(() => this.displayedEventTypes().includes('comment'));

   public readonly votesOn = computed(() => this.displayedEventTypes().includes('vote'));

   public readonly displayedEvents = computed(() => {
      const filterText = this.filter().trim();
      const typeFiltered = this.events().filter((event) => this.displayedEventTypes().includes(event.type));

      if (!filterText) {
         return typeFiltered;
      }
      // Accent- and case-insensitive match, e.g. "ertekeles" also finds "Értékelés".
      const needle = this.normalize(filterText);
      return typeFiltered.filter((event) => {
         if (!this.isComment(event.type, event.event)) {
            return true;
         }
         return this.normalize(event.event.commentBody?.message?.raw ?? '').includes(needle);
      });
   });

   // #endregion Public Accessors (3)

   // #region Public Methods (9)

   public isComment(eventType: EventType, event: Comment | Vote): event is Comment {
      return eventType === 'comment';
   }

   public isVote(eventType: EventType, event: Comment | Vote): event is Vote {
      return eventType === 'vote';
   }

   public disableEvent(event: EventType): void {
      this.displayedEventTypes.update((types) => types.filter((type) => type !== event));
   }

   public enableEvent(event: EventType): void {
      this.displayedEventTypes.update((types) => (types.includes(event) ? types : [...types, event]));
      if (event === 'vote') {
         this.filter.set('');
      }
   }

   public toggleEvent(event: EventType): void {
      if (this.displayedEventTypes().includes(event)) {
         this.disableEvent(event);
      } else {
         this.enableEvent(event);
      }
   }

   public onFilterChanged(value: string): void {
      this.filter.set(value);
   }

   public onClearFilter(): void {
      this.filter.set('');
   }

   public pushEvent(event: LiveCommentEvent): void {
      this.events.update((list) => [event, ...list.slice(0, MAX_EVENTS - 1)]);
      if (this.isVote(event.type, event.event)) {
         this.pushVoteFlow(event.event);
      }
   }

   public removeFlowItem(id: number, event: AnimationEvent): void {
      // The badge spinner also bubbles animationend; only the float animation frees an item.
      if (event.animationName !== VOTE_FLOW_ANIMATION) {
         return;
      }
      this.voteFlow.update((list) => list.filter((item) => item.id !== id));
   }

   public async ngOnInit(): Promise<void> {
      this.liveDataService.startLiveVotes();
      this.liveDataService.startLiveComments();
      this.liveDataService.commentEvents
         .pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
         .subscribe((event) => this.pushEvent({ type: 'comment', event }));
      this.liveDataService.voteEvents
         .pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
         .subscribe((event) => this.pushEvent({ type: 'vote', event }));
   }

   public async ngOnDestroy(): Promise<void> {
      await this.liveDataService.stopLiveVotes();
      await this.liveDataService.stopLiveComments();
   }

   // #endregion Public Methods (9)

   // #region Private Methods (2)

   private pushVoteFlow(vote: Vote): void {
      if (vote.vote !== 1 && vote.vote !== -1) {
         return;
      }
      const item: VoteFlowItem = {
         id: this.nextFlowId++,
         userId: vote.voterUserId || null,
         direction: vote.vote === 1 ? 'up' : 'down',
      };
      this.voteFlow.update((list) => [...list.slice(-(MAX_FLOW_ITEMS - 1)), item]);
   }

   /** Lowercases and strips accents so filtering is accent-insensitive. */
   private normalize(text: string): string {
      return text.toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/gu, '');
   }

   // #endregion Private Methods (2)
}
