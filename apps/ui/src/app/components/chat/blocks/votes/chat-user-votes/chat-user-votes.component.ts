import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { UserVotesBlock } from '@app/types/chat.type';
import type { UserVotes, UserVoteWindow, VoteBarRow, VoteCommentItem } from '@app/types/vote.type';
import { VoteService } from '@services/data/vote.service';
import { ChatBlockComponent } from '../../../shared/chat-block/chat-block.component';
import {
   ChatBlockCompactDirective,
   ChatBlockFullDirective,
} from '../../../shared/chat-block/chat-block-views.directive';
import { ChatVoteCard, VOTE_TOP_FACES } from '../chat-vote-card';
import { ChatVoteBarsComponent } from '../chat-vote-bars/chat-vote-bars.component';
import { ChatVoteCommentsComponent } from '../chat-vote-comments/chat-vote-comments.component';
import { ChatVoteThreadsComponent } from '../chat-vote-threads/chat-vote-threads.component';
import { ChatVoteTimelineComponent, bucketSeries } from '../chat-vote-timeline.component';
import { ChatVoterComponent } from '../../../shared/chat-voter.component';

/** A `userVotes` block of a chat answer: what a user voted on in a period (`GET /api/votes/user-votes`). */
@Component({
   selector: 'regor-chat-user-votes',
   templateUrl: './chat-user-votes.component.html',
   styleUrl: '../chat-vote-card.scss',
   imports: [
      FaIconComponent,
      ChatBlockComponent,
      ChatBlockFullDirective,
      ChatBlockCompactDirective,
      ChatVoteBarsComponent,
      ChatVoteCommentsComponent,
      ChatVoteThreadsComponent,
      ChatVoteTimelineComponent,
      ChatVoterComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserVotesComponent extends ChatVoteCard<UserVotesBlock, UserVotes> {
   private readonly voteService = inject(VoteService);

   protected load(block: UserVotesBlock, window: UserVoteWindow, limit: number | null) {
      return this.voteService.getUserVotes({
         userId: block.userId,
         vote: block.vote,
         limit: limit ?? block.limit,
         ...window,
      });
   }

   public readonly title = computed(() => this.filterTitle());
   public readonly total = computed(() => (this.data()?.upvotes ?? 0) + (this.data()?.downvotes ?? 0));

   /** The faces next to the totals: the authors voted on most. */
   public readonly topFaces = computed(() => (this.data()?.authors ?? []).slice(0, VOTE_TOP_FACES));

   public readonly authorRows = computed((): VoteBarRow[] =>
      (this.data()?.authors ?? []).map((author) => ({
         key: author.authorUserId,
         userId: author.authorUserId,
         fallbackName: author.authorDisplayName,
         upvotes: author.upvotes,
         downvotes: author.downvotes,
      })),
   );
   public readonly moreAuthors = computed(() =>
      Math.max(0, (this.data()?.authorCount ?? 0) - (this.data()?.authors.length ?? 0)),
   );

   public readonly forumRows = computed((): VoteBarRow[] =>
      (this.data()?.forums ?? []).map((forum) => ({
         key: forum.forumId,
         forumId: forum.forumId,
         label: this.forumName()(forum.forumId),
         upvotes: forum.upvotes,
         downvotes: forum.downvotes,
      })),
   );

   public readonly starts = computed(() => (this.data()?.timeline ?? []).map((bucket) => bucket.start));
   public readonly series = computed(() =>
      bucketSeries(this.data()?.timeline ?? [], this.showUp(), this.showDown()),
   );

   public readonly comments = computed((): VoteCommentItem[] =>
      (this.data()?.comments ?? []).map((item) => ({
         upvotes: item.vote === 'up' ? 1 : 0,
         downvotes: item.vote === 'down' ? 1 : 0,
         comment: item.comment,
      })),
   );
}
