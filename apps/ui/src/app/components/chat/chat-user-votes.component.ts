import {
   ChangeDetectionStrategy,
   Component,
   computed,
   effect,
   inject,
   input,
   model,
   output,
   signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { UserVotesBlock } from '@app/types/chat.type';
import type { UserVoteDirection, UserVotesQuery } from '@app/types/vote.type';
import { EssentialDataService } from '@services/data/essential-data.service';
import { VoteService } from '@services/data/vote.service';
import { ChatCollapseDirective } from './chat-collapse.directive';
import { ChatVoteTimelineComponent } from './chat-vote-timeline.component';
import { ChatVoterComponent } from './chat-voter.component';
import { CompactCommentComponent } from '../common/compact-comment/compact-comment.component';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';

/** Comments shown before "még N". */
const PREVIEW = 5;
/** Profile pictures next to the totals. */
const TOP_FACES = 6;
/** "Több" reloads with the most the API lists. */
const MAX_LIMIT = 200;

const DAY_TIME = new Intl.DateTimeFormat('hu-HU', {
   month: 'short',
   day: 'numeric',
   hour: '2-digit',
   minute: '2-digit',
});
const TIME = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });

export type VoteFilter = 'all' | UserVoteDirection;

/** Makes the ids of the collapsible bodies unique. */
let nextInstance = 0;

/**
 * A `userVotes` block of a chat answer: what a user voted on in a period. The block only holds the parameters; the
 * card loads the votes from `GET /api/votes/user-votes` with the block's fixed window, so a reopened conversation
 * shows the period it was answered for. "Frissítés" reloads with `lastHours`, the window that ends now.
 */
@Component({
   selector: 'regor-chat-user-votes',
   templateUrl: './chat-user-votes.component.html',
   styleUrl: './chat-user-votes.component.scss',
   imports: [
      RouterLink,
      FaIconComponent,
      ChatCollapseDirective,
      ChatVoteTimelineComponent,
      ChatVoterComponent,
      CompactCommentComponent,
      ForumGlyphComponent,
      UserBadgeComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserVotesComponent {
   private readonly voteService = inject(VoteService);
   private readonly forums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   public readonly block = input.required<UserVotesBlock>();
   public readonly open = model(true);
   /** A user was clicked: open that user's cadre sheet. */
   public readonly userOpened = output<string>();

   public readonly bodyId = `cuv-body-${nextInstance++}`;
   public readonly filter = signal<VoteFilter>('all');
   public readonly showAll = signal(false);

   // #region Loading

   /** A card folded from the start loads nothing until it is opened. */
   private readonly everOpened = signal(false);
   /** Listed comments asked for; "Több" raises it. */
   private readonly limit = signal<number | null>(null);
   /** Refreshed at least once: the window then ends now instead of at the block's `to`. */
   private readonly live = signal(false);
   /** Bumped to load the same query again. */
   private readonly tick = signal(0);

   private readonly votes = rxResource({
      params: () =>
         this.everOpened()
            ? { block: this.block(), limit: this.limit(), live: this.live(), tick: this.tick() }
            : undefined,
      stream: ({ params }) => {
         const { block } = params;
         const base = { userId: block.userId, vote: block.vote, limit: params.limit ?? block.limit };
         const query: UserVotesQuery =
            params.live && block.lastHours != null
               ? { ...base, lastHours: block.lastHours }
               : { ...base, from: block.from, to: block.to };
         return this.voteService.getUserVotes(query);
      },
   });

   public readonly data = computed(() => (this.votes.hasValue() ? this.votes.value() : null));
   public readonly loading = computed(() => this.votes.isLoading() || (!this.data() && !this.votes.error()));
   /** The server's plain-text `400` reason, when it sent one. */
   public readonly failure = computed(() => {
      const error = this.votes.error();
      if (!error) return null;
      const reason = error instanceof HttpErrorResponse && typeof error.error === 'string' ? error.error : '';
      return reason || 'Nem sikerült betölteni a szavazatokat.';
   });

   constructor() {
      effect(() => {
         if (this.open()) this.everOpened.set(true);
      });
   }

   /** Loads the votes again; a window given in hours then ends now. */
   public refresh(): void {
      this.live.set(true);
      this.tick.update((tick) => tick + 1);
   }

   public loadMore(): void {
      this.limit.set(MAX_LIMIT);
   }

   public readonly canLoadMore = computed(
      () => (this.limit() ?? this.block().limit) < MAX_LIMIT && !!this.data()?.commentsTruncated,
   );

   // #endregion Loading

   public readonly showUp = computed(() => this.block().vote !== 'down');
   public readonly showDown = computed(() => this.block().vote !== 'up');
   public readonly total = computed(() => (this.data()?.upvotes ?? 0) + (this.data()?.downvotes ?? 0));

   public readonly title = computed(() => {
      switch (this.block().vote) {
         case 'up':
            return 'Upvote-ok';
         case 'down':
            return 'Downvote-ok';
         default:
            return 'Szavazatok';
      }
   });

   /** The whole window in the viewer's time zone. */
   public readonly range = computed(() => {
      const from = new Date(this.data()?.from ?? this.block().from);
      const to = new Date(this.data()?.to ?? this.block().to);
      const sameDay = from.toDateString() === to.toDateString();
      return `${DAY_TIME.format(from)} – ${sameDay ? TIME.format(to) : DAY_TIME.format(to)}`;
   });

   /** "elmúlt 5 óra" / "elmúlt 3 nap" for a look-back, otherwise the range itself. */
   public readonly period = computed(() => {
      const hours = this.block().lastHours;
      if (hours == null) return this.range();
      return hours >= 48 && hours % 24 === 0 ? `elmúlt ${hours / 24} nap` : `elmúlt ${hours} óra`;
   });

   public readonly forumName = computed(() => {
      const names = new Map(this.forums().map((forum) => [forum.disqusID, forum.name]));
      return (forumId: string) => names.get(forumId) || forumId;
   });

   // #region Lists

   /** Bars of the author list are scaled to the author voted on most. */
   public readonly authorMax = computed(() =>
      Math.max(1, ...(this.data()?.authors ?? []).map((a) => a.upvotes + a.downvotes)),
   );
   public readonly moreAuthors = computed(() =>
      Math.max(0, (this.data()?.authorCount ?? 0) - (this.data()?.authors.length ?? 0)),
   );
   /** The faces next to the totals: the authors voted on most. */
   public readonly topFaces = computed(() => (this.data()?.authors ?? []).slice(0, TOP_FACES));
   public readonly forumMax = computed(() =>
      Math.max(1, ...(this.data()?.forums ?? []).map((f) => f.upvotes + f.downvotes)),
   );

   public percent(value: number, max: number): number {
      return (value / max) * 100;
   }

   // #endregion Lists

   // #region Comments

   public readonly filtered = computed(() => {
      const filter = this.filter();
      const comments = this.data()?.comments ?? [];
      return filter === 'all' ? comments : comments.filter((c) => c.vote === filter);
   });
   public readonly visible = computed(() =>
      this.showAll() ? this.filtered() : this.filtered().slice(0, PREVIEW),
   );
   public readonly hidden = computed(() => this.filtered().length - this.visible().length);

   public setFilter(filter: VoteFilter): void {
      this.filter.set(filter);
      this.showAll.set(false);
   }

   // #endregion Comments
}
