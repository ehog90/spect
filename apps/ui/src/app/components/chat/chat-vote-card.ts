import { Directive, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import type { UserVoteFilter, UserVoteWindow } from '@app/types/vote.type';
import { EssentialDataService } from '@services/data/essential-data.service';
import type { Observable } from 'rxjs';

/** "Több" reloads with the most the API lists. */
export const VOTE_MAX_LIMIT = 200;
/** Profile pictures next to the totals. */
export const VOTE_TOP_FACES = 6;

const DAY_TIME = new Intl.DateTimeFormat('hu-HU', {
   month: 'short',
   day: 'numeric',
   hour: '2-digit',
   minute: '2-digit',
});
const TIME = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });

/** What every vote block of a chat answer carries: a user, a direction filter and a window of comment post time. */
export type VoteWindowBlock = {
   userId: string;
   vote: UserVoteFilter;
   from: string;
   to: string;
   lastHours: number | null;
   limit?: number;
};

/** What every vote response carries: the window actually used. Responses with a comment list also say if it was cut. */
type VoteWindowData = { from: string; to: string; commentsTruncated?: boolean };

/** Makes the ids of the collapsible bodies unique. */
let nextInstance = 0;

/**
 * The shared part of the chat's vote cards (`userVotes`, `userVotesReceived`, `userVoteBalances`). A block holds only
 * the parameters; the card loads the data itself with the block's fixed `from`/`to`, so a reopened conversation
 * shows the period it was answered for. "Frissítés" reloads with `lastHours`, the window ending now. A card folded
 * from the start loads nothing until it is opened.
 */
@Directive()
export abstract class ChatVoteCard<B extends VoteWindowBlock, D extends VoteWindowData> {
   private readonly forums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   public readonly block = input.required<B>();
   public readonly open = model(true);
   /** A user was clicked: open that user's cadre sheet. */
   public readonly userOpened = output<string>();

   public readonly bodyId = `cvc-body-${nextInstance++}`;

   /** Loads the card's data for a window; `limit` is `null` until "Több" raises it. */
   protected abstract load(block: B, window: UserVoteWindow, limit: number | null): Observable<D>;

   // #region Loading

   private readonly everOpened = signal(false);
   /** Listed comments asked for; "Több" raises it. */
   private readonly limit = signal<number | null>(null);
   /** Refreshed at least once: the window then ends now instead of at the block's `to`. */
   private readonly live = signal(false);
   /** Bumped to load the same query again. */
   private readonly tick = signal(0);

   private readonly resource = rxResource({
      params: () =>
         this.everOpened()
            ? { block: this.block(), limit: this.limit(), live: this.live(), tick: this.tick() }
            : undefined,
      stream: ({ params }) => {
         const { block } = params;
         const window: UserVoteWindow =
            params.live && block.lastHours != null
               ? { lastHours: block.lastHours }
               : { from: block.from, to: block.to };
         return this.load(block, window, params.limit);
      },
   });

   public readonly data = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
   public readonly loading = computed(
      () => this.resource.isLoading() || (!this.data() && !this.resource.error()),
   );
   /** The server's plain-text `400` reason, when it sent one. */
   public readonly failure = computed(() => {
      const error = this.resource.error();
      if (!error) return null;
      const reason = error instanceof HttpErrorResponse && typeof error.error === 'string' ? error.error : '';
      return reason || 'Nem sikerült betölteni a szavazatokat.';
   });

   constructor() {
      effect(() => {
         if (this.open()) this.everOpened.set(true);
      });
   }

   /** Loads the data again; a window given in hours then ends now. */
   public refresh(): void {
      this.live.set(true);
      this.tick.update((tick) => tick + 1);
   }

   public loadMore(): void {
      this.limit.set(VOTE_MAX_LIMIT);
   }

   /** The comment list was cut and a higher `limit` can still list more. */
   public readonly canLoadMore = computed(
      () => (this.limit() ?? this.block().limit ?? 0) < VOTE_MAX_LIMIT && !!this.data()?.commentsTruncated,
   );

   // #endregion Loading

   // #region Labels

   public readonly showUp = computed(() => this.block().vote !== 'down');
   public readonly showDown = computed(() => this.block().vote !== 'up');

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

   /** "Upvote-ok" / "Downvote-ok" / "Szavazatok", after an optional prefix ("Kapott upvote-ok"). */
   protected filterTitle(prefix = ''): string {
      const noun = { up: 'upvote-ok', down: 'downvote-ok', all: 'szavazatok' }[this.block().vote];
      const text = prefix ? `${prefix} ${noun}` : noun;
      return text.charAt(0).toUpperCase() + text.slice(1);
   }

   /** Name of a forum from the watched forums; the id until they load or when unknown. */
   public readonly forumName = computed(() => {
      const names = new Map(this.forums().map((forum) => [forum.disqusID, forum.name]));
      return (forumId: string) => names.get(forumId) || forumId;
   });

   // #endregion Labels
}
