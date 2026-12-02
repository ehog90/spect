import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { UserVoteDirection, UserVoteFilter, VoteCommentItem } from '@app/types/vote.type';
import { CompactCommentComponent } from '../../../../common/compact-comment/compact-comment.component';

/** Comments shown before "még N". */
const PREVIEW = 5;

/**
 * The comments of a vote card, newest first, each marked with its vote: the vote the user gave (`given`) or the
 * votes the comment got (`received`). With `vote: 'all'` a segmented filter narrows the list on the client. The
 * list is never used for statistics; when the server cut it, the footer says how many there are in all.
 */
@Component({
   selector: 'regor-chat-vote-comments',
   templateUrl: './chat-vote-comments.component.html',
   styleUrl: './chat-vote-comments.component.scss',
   imports: [FaIconComponent, CompactCommentComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatVoteCommentsComponent {
   public readonly items = input.required<VoteCommentItem[]>();
   public readonly mode = input.required<'given' | 'received'>();
   public readonly vote = input.required<UserVoteFilter>();
   /** All voted comments of the window, for the footer of a cut list. */
   public readonly total = input.required<number>();
   public readonly truncated = input(false);
   public readonly canLoadMore = input(false);
   public readonly loadMore = output<void>();

   public readonly filter = signal<UserVoteFilter>('all');
   public readonly showAll = signal(false);

   public readonly showUp = computed(() => this.vote() !== 'down');
   public readonly showDown = computed(() => this.vote() !== 'up');
   public readonly title = computed(() =>
      this.mode() === 'given' ? 'Szavazott kommentek' : 'Szavazatot kapott kommentek',
   );

   public readonly filtered = computed(() => {
      const filter = this.filter();
      const items = this.items();
      if (filter === 'all') return items;
      return items.filter((item) => (filter === 'up' ? item.upvotes : item.downvotes) > 0);
   });
   public readonly visible = computed(() =>
      this.showAll() ? this.filtered() : this.filtered().slice(0, PREVIEW),
   );
   public readonly hidden = computed(() => this.filtered().length - this.visible().length);

   public setFilter(filter: UserVoteFilter): void {
      this.filter.set(filter);
      this.showAll.set(false);
   }

   /** The colour of the comment's edge: the direction that won, none on a tie. */
   public lean(item: VoteCommentItem): UserVoteDirection | null {
      if (item.upvotes === item.downvotes) return null;
      return item.upvotes > item.downvotes ? 'up' : 'down';
   }
}
