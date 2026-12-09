import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ChatVoterComponent } from '@components/chat/shared/chat-voter.component';

type StackedVoter = { userId: string; vote: 'up' | 'down' };

const MAX_SHOWN = 20;

/**
 * The voters of a comment in the user badge as overlapping profile pictures, each with a small thumb for the
 * direction of its vote. At most 20 are shown; with more, a "+N" button at the end opens the full list in place.
 */
@Component({
   selector: 'regor-comment-voter-stack',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [FaIconComponent, ChatVoterComponent],
   host: { '[class.expanded]': 'expanded()' },
   template: `
      <div class="row" role="group" [attr.aria-label]="label()">
         @for (voter of shown(); track voter.userId; let index = $index) {
            <span class="voter" [style.z-index]="shown().length - index">
               <regor-chat-voter [userId]="voter.userId" [showName]="false" />
               <span class="mark" [class.mark-down]="voter.vote === 'down'" aria-hidden="true">
                  <fa-icon [icon]="['fas', voter.vote === 'up' ? 'thumbs-up' : 'thumbs-down']" />
               </span>
            </span>
         }
         @if (expanded()) {
            <button type="button" class="more" (click)="toggled.emit()">Kevesebb</button>
         } @else if (hidden() > 0) {
            <button
               type="button"
               class="more"
               [attr.aria-label]="hidden() + ' további szavazó megjelenítése'"
               (click)="toggled.emit()"
            >
               +{{ hidden() }}
            </button>
         }
      </div>
   `,
   styleUrl: './comment-voter-stack.component.scss',
})
export class CommentVoterStackComponent {
   public readonly upvoters = input<string[]>([]);
   public readonly downvoters = input<string[]>([]);
   public readonly expanded = input(false);
   public readonly toggled = output();

   private readonly all = computed<StackedVoter[]>(() => [
      ...this.upvoters().map((userId) => ({ userId, vote: 'up' as const })),
      ...this.downvoters().map((userId) => ({ userId, vote: 'down' as const })),
   ]);

   public readonly shown = computed<StackedVoter[]>(() => {
      const all = this.all();
      if (this.expanded() || all.length <= MAX_SHOWN) {
         return all;
      }
      // Both directions stay represented, with up to half of the places for the downvotes.
      const ups = this.upvoters().length;
      const downPlaces = Math.min(all.length - ups, Math.floor(MAX_SHOWN / 2));
      const upPlaces = Math.min(ups, MAX_SHOWN - downPlaces);
      const downShown = MAX_SHOWN - upPlaces;
      return all.filter((_, index) => (index < ups ? index < upPlaces : index - ups < downShown));
   });

   public readonly hidden = computed(() => this.all().length - this.shown().length);

   public readonly label = computed(() => {
      const parts = [
         this.upvoters().length ? `${this.upvoters().length} upvote` : '',
         this.downvoters().length ? `${this.downvoters().length} downvote` : '',
      ].filter(Boolean);
      return parts.join(', ');
   });
}
