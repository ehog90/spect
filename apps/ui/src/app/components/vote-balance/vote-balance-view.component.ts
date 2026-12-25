import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { UserVoteBalance, UserVoteFilter, VotePartner } from '@app/types/vote.type';
import { voteBalanceSides } from '@helpers/vote-balance.helper';
import { injectVoteShades } from '@helpers/vote-shades.helper';
import { ChatVoteTimelineComponent, balanceSeries } from '../chat/blocks/votes/chat-vote-timeline.component';
import { ChatVoterComponent } from '../chat/shared/chat-voter.component';

/**
 * The body of a vote balance: two columns of totals, a mirrored timeline (given above the axis, received below) and
 * the partners with a diverging bar each. Used by the chat's `userVoteBalances` card and the cadre sheet. The host
 * provides the `--cuv-*` tokens and the `cuv` container.
 */
@Component({
   selector: 'regor-vote-balance-view',
   templateUrl: './vote-balance-view.component.html',
   styleUrls: ['../chat/blocks/votes/chat-vote-card.scss', './vote-balance-view.component.scss'],
   imports: [FaIconComponent, ChatVoteTimelineComponent, ChatVoterComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
   host: {
      '[style.--cuv-up]': 'shades().up',
      '[style.--cuv-down]': 'shades().down',
   },
})
export class VoteBalanceViewComponent {
   public readonly data = input.required<UserVoteBalance>();
   public readonly vote = input<UserVoteFilter>('all');
   /** Avatar colour of a tinted cadre sheet; the theme primary without it. */
   public readonly accent = input<string | null>(null);
   /** Partners listed before "show all"; `null` lists every partner. */
   public readonly partnerLimit = input<number | null>(null);
   public readonly openUser = output<string>();

   protected readonly shades = injectVoteShades(() => this.accent());
   protected readonly allPartners = signal(false);
   protected readonly showUp = computed(() => this.vote() !== 'down');
   protected readonly showDown = computed(() => this.vote() !== 'up');
   protected readonly sides = computed(() => voteBalanceSides(this.data()));
   protected readonly starts = computed(() => this.data().timeline.map((bucket) => bucket.start));
   protected readonly series = computed(() =>
      balanceSeries(this.data().timeline, this.showUp(), this.showDown(), this.shades()),
   );
   protected readonly partners = computed(() => {
      const limit = this.partnerLimit();
      const partners = this.data().partners;
      return limit === null || this.allPartners() ? partners : partners.slice(0, limit);
   });
   protected readonly canToggle = computed(() => {
      const limit = this.partnerLimit();
      return limit !== null && this.data().partners.length > limit;
   });
   protected readonly unlistedPartners = computed(() =>
      Math.max(0, this.data().partnerCount - this.data().partners.length),
   );

   /** Both halves of the diverging bars share one scale: the largest side of any partner. */
   private readonly partnerMax = computed(() =>
      Math.max(
         1,
         ...this.data().partners.flatMap((p) => [
            p.givenUpvotes + p.givenDownvotes,
            p.receivedUpvotes + p.receivedDownvotes,
         ]),
      ),
   );

   protected width(value: number): number {
      return (value / this.partnerMax()) * 100;
   }

   protected togglePartners(): void {
      this.allPartners.update((all) => !all);
   }

   /** Screen-reader text of a partner row; the bars themselves are hidden from it. */
   protected partnerLabel(partner: VotePartner): string {
      const parts: string[] = [];
      if (this.showUp()) {
         parts.push(`adott ${partner.givenUpvotes} upvote, kapott ${partner.receivedUpvotes} upvote`);
      }
      if (this.showDown()) {
         parts.push(`adott ${partner.givenDownvotes} downvote, kapott ${partner.receivedDownvotes} downvote`);
      }
      return parts.join('; ');
   }
}
