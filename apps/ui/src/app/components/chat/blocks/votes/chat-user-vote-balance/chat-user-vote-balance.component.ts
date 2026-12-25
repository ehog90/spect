import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { UserVoteBalanceBlock } from '@app/types/chat.type';
import type { UserVoteBalance, UserVoteWindow } from '@app/types/vote.type';
import { VoteBalanceViewComponent } from '@components/vote-balance/vote-balance-view.component';
import { isVoteBalanceEmpty, voteBalanceSides } from '@helpers/vote-balance.helper';
import { injectVoteShades } from '@helpers/vote-shades.helper';
import { VoteService } from '@services/data/vote.service';
import { ChatBlockComponent } from '../../../shared/chat-block/chat-block.component';
import {
   ChatBlockCompactDirective,
   ChatBlockFullDirective,
} from '../../../shared/chat-block/chat-block-views.directive';
import { ChatVoteCard } from '../chat-vote-card';

/**
 * A `userVoteBalances` block of a chat answer: the votes a user gave and got in a period, side by side
 * (`GET /api/votes/user-vote-balance`). The full view is the shared `regor-vote-balance-view`.
 */
@Component({
   selector: 'regor-chat-user-vote-balance',
   templateUrl: './chat-user-vote-balance.component.html',
   styleUrls: ['../chat-vote-card.scss'],
   imports: [
      FaIconComponent,
      ChatBlockComponent,
      ChatBlockFullDirective,
      ChatBlockCompactDirective,
      VoteBalanceViewComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserVoteBalanceComponent extends ChatVoteCard<UserVoteBalanceBlock, UserVoteBalance> {
   private readonly voteService = inject(VoteService);
   protected readonly shades = injectVoteShades();

   protected load(block: UserVoteBalanceBlock, window: UserVoteWindow) {
      return this.voteService.getUserVoteBalance({ userId: block.userId, vote: block.vote, ...window });
   }

   public readonly title = computed(() => {
      const vote = this.block().vote;
      return vote === 'all' ? 'Szavazatmérleg' : `Szavazatmérleg · ${vote === 'up' ? 'upvote' : 'downvote'}`;
   });

   public readonly sides = computed(() => {
      const data = this.data();
      return data ? voteBalanceSides(data) : [];
   });

   public readonly empty = computed(() => {
      const data = this.data();
      return !data || isVoteBalanceEmpty(data);
   });
}
