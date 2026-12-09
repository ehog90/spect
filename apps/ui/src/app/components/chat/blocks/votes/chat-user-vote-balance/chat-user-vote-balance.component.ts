import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type { UserVoteBalanceBlock } from '@app/types/chat.type';
import type { UserVoteBalance, UserVoteWindow, VotePartner } from '@app/types/vote.type';
import { VoteService } from '@services/data/vote.service';
import { ChatBlockComponent } from '../../../shared/chat-block/chat-block.component';
import {
   ChatBlockCompactDirective,
   ChatBlockFullDirective,
} from '../../../shared/chat-block/chat-block-views.directive';
import { ChatVoteCard } from '../chat-vote-card';
import { ChatVoteTimelineComponent, balanceSeries } from '../chat-vote-timeline.component';
import { ChatVoterComponent } from '../../../shared/chat-voter.component';

/**
 * A `userVoteBalances` block of a chat answer: the votes a user gave and got in a period, side by side
 * (`GET /api/votes/user-vote-balance`). Two columns of totals, a mirrored timeline (given above the axis, received
 * below) and the partners with a diverging bar each: given to the left, received to the right.
 */
@Component({
   selector: 'regor-chat-user-vote-balance',
   templateUrl: './chat-user-vote-balance.component.html',
   styleUrls: ['../chat-vote-card.scss', './chat-user-vote-balance.component.scss'],
   imports: [
      FaIconComponent,
      ChatBlockComponent,
      ChatBlockFullDirective,
      ChatBlockCompactDirective,
      ChatVoteTimelineComponent,
      ChatVoterComponent,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserVoteBalanceComponent extends ChatVoteCard<UserVoteBalanceBlock, UserVoteBalance> {
   private readonly voteService = inject(VoteService);

   protected load(block: UserVoteBalanceBlock, window: UserVoteWindow) {
      return this.voteService.getUserVoteBalance({ userId: block.userId, vote: block.vote, ...window });
   }

   public readonly title = computed(() => {
      const vote = this.block().vote;
      return vote === 'all' ? 'Szavazatmérleg' : `Szavazatmérleg · ${vote === 'up' ? 'upvote' : 'downvote'}`;
   });

   public readonly givenTotal = computed(
      () => (this.data()?.given.upvotes ?? 0) + (this.data()?.given.downvotes ?? 0),
   );
   public readonly receivedTotal = computed(
      () => (this.data()?.received.upvotes ?? 0) + (this.data()?.received.downvotes ?? 0),
   );
   /** The two columns of totals. */
   public readonly sides = computed(() => {
      const data = this.data();
      if (!data) return [];
      return [
         {
            key: 'given',
            label: 'Adott',
            icon: 'paper-plane' as IconName,
            data: data.given,
            people: 'szerzőre',
         },
         {
            key: 'received',
            label: 'Kapott',
            icon: 'inbox' as IconName,
            data: data.received,
            people: 'szavazótól',
         },
      ];
   });

   public readonly empty = computed(() => this.givenTotal() + this.receivedTotal() === 0);

   public readonly starts = computed(() => (this.data()?.timeline ?? []).map((bucket) => bucket.start));
   public readonly series = computed(() =>
      balanceSeries(this.data()?.timeline ?? [], this.showUp(), this.showDown()),
   );

   public readonly morePartners = computed(() =>
      Math.max(0, (this.data()?.partnerCount ?? 0) - (this.data()?.partners.length ?? 0)),
   );

   /** Both halves of the diverging bars share one scale: the largest side of any partner. */
   private readonly partnerMax = computed(() =>
      Math.max(
         1,
         ...(this.data()?.partners ?? []).flatMap((p) => [
            p.givenUpvotes + p.givenDownvotes,
            p.receivedUpvotes + p.receivedDownvotes,
         ]),
      ),
   );

   public width(value: number): number {
      return (value / this.partnerMax()) * 100;
   }

   /** Screen-reader text of a partner row; the bars themselves are hidden from it. */
   public partnerLabel(partner: VotePartner): string {
      const parts: string[] = [];
      if (this.showUp())
         parts.push(`adott ${partner.givenUpvotes} upvote, kapott ${partner.receivedUpvotes} upvote`);
      if (this.showDown()) {
         parts.push(`adott ${partner.givenDownvotes} downvote, kapott ${partner.receivedDownvotes} downvote`);
      }
      return parts.join('; ');
   }
}
