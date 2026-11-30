import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { UserVoteDirection, UserVotesBlock } from '@app/types/chat.type';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ChatCollapseDirective } from './chat-collapse.directive';
import { ChatVoteTimelineComponent } from './chat-vote-timeline.component';
import { ChatVoterNameComponent } from './chat-voter-name.component';
import { CompactCommentComponent } from '../common/compact-comment/compact-comment.component';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { UserBadgeComponent } from '../user-badge/user-badge.component';

/** Comments shown before "még N". */
const PREVIEW = 5;
/** A window that ends this close to now reads as "elmúlt N óra". */
const NOW_TOLERANCE_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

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
 * A `userVotes` block of a chat answer: what a user voted on in a period. Everything comes with the block: the
 * totals, the timeline, the authors, forums and threads voted on most, and the voted comments.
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
      ChatVoterNameComponent,
      CompactCommentComponent,
      ForumGlyphComponent,
      UserBadgeComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserVotesComponent {
   private readonly forums = toSignal(inject(EssentialDataService).getWatchedForums(), { initialValue: [] });

   public readonly block = input.required<UserVotesBlock>();
   public readonly open = model(true);
   /** A user was clicked: open that user's cadre sheet. */
   public readonly userOpened = output<string>();

   public readonly bodyId = `cuv-body-${nextInstance++}`;
   public readonly filter = signal<VoteFilter>('all');
   public readonly showAll = signal(false);

   public readonly showUp = computed(() => this.block().vote !== 'down');
   public readonly showDown = computed(() => this.block().vote !== 'up');
   public readonly total = computed(() => this.block().upvotes + this.block().downvotes);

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
      const from = new Date(this.block().from);
      const to = new Date(this.block().to);
      const sameDay = from.toDateString() === to.toDateString();
      return `${DAY_TIME.format(from)} – ${sameDay ? TIME.format(to) : DAY_TIME.format(to)}`;
   });

   /** "elmúlt 5 óra" / "elmúlt 3 nap" when the window ends about now, otherwise the range itself. */
   public readonly period = computed(() => {
      const from = Date.parse(this.block().from);
      const to = Date.parse(this.block().to);
      if (Math.abs(Date.now() - to) > NOW_TOLERANCE_MS) return this.range();
      const hours = Math.round((to - from) / HOUR_MS);
      return hours >= 48 && hours % 24 === 0 ? `elmúlt ${hours / 24} nap` : `elmúlt ${hours} óra`;
   });

   public readonly forumName = computed(() => {
      const names = new Map(this.forums().map((forum) => [forum.disqusID, forum.name]));
      return (forumId: string) => names.get(forumId) || forumId;
   });

   // #region Lists

   /** Bars of the author list are scaled to the author voted on most. */
   public readonly authorMax = computed(() =>
      Math.max(1, ...this.block().authors.map((a) => a.upvotes + a.downvotes)),
   );
   public readonly moreAuthors = computed(() =>
      Math.max(0, this.block().authorCount - this.block().authors.length),
   );
   public readonly forumMax = computed(() =>
      Math.max(1, ...this.block().forums.map((f) => f.upvotes + f.downvotes)),
   );

   public percent(value: number, max: number): number {
      return (value / max) * 100;
   }

   // #endregion Lists

   // #region Comments

   public readonly filtered = computed(() => {
      const filter = this.filter();
      const comments = this.block().comments;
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
