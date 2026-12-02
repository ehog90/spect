import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { UserVotesReceivedBlock } from '@app/types/chat.type';
import type { UserVotesReceived, UserVoteWindow, VoteBarRow } from '@app/types/vote.type';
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

/**
 * A `userVotesReceived` block of a chat answer: the votes a user's comments got in a period, and from whom
 * (`GET /api/votes/user-votes-received`). Laid out like `userVotes`, with the top voters instead of the authors and
 * each comment with its ▲ / ▼ counts.
 */
@Component({
   selector: 'regor-chat-user-votes-received',
   templateUrl: './chat-user-votes-received.component.html',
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
export class ChatUserVotesReceivedComponent extends ChatVoteCard<UserVotesReceivedBlock, UserVotesReceived> {
   private readonly voteService = inject(VoteService);

   protected load(block: UserVotesReceivedBlock, window: UserVoteWindow, limit: number | null) {
      return this.voteService.getUserVotesReceived({
         userId: block.userId,
         vote: block.vote,
         limit: limit ?? block.limit,
         ...window,
      });
   }

   public readonly title = computed(() => this.filterTitle('kapott'));
   /** Votes, not comments. */
   public readonly total = computed(() => (this.data()?.upvotes ?? 0) + (this.data()?.downvotes ?? 0));

   public readonly topFaces = computed(() => (this.data()?.voters ?? []).slice(0, VOTE_TOP_FACES));

   public readonly voterRows = computed((): VoteBarRow[] =>
      (this.data()?.voters ?? []).map((voter) => ({
         key: voter.voterUserId,
         userId: voter.voterUserId,
         upvotes: voter.upvotes,
         downvotes: voter.downvotes,
      })),
   );
   public readonly moreVoters = computed(() =>
      Math.max(0, (this.data()?.voterCount ?? 0) - (this.data()?.voters.length ?? 0)),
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
}
