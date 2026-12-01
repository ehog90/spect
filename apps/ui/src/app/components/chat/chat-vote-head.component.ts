import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import { UserBadgeComponent } from '../user-badge/user-badge.component';

/**
 * Header of a chat vote card: the user's badge (opens the cadre sheet), the kind and period as the fold toggle, and
 * "Frissítés". On phones the refresh button shrinks to its icon.
 */
@Component({
   selector: 'regor-chat-vote-head',
   template: `
      <button type="button" class="cvh-badge" title="Káderlap megnyitása" (click)="userOpened.emit(userId())">
         <regor-user-badge [userId]="userId()" [removeEnabled]="false" />
      </button>
      <button
         type="button"
         class="cvh-toggle"
         [attr.aria-expanded]="open()"
         [attr.aria-controls]="bodyId()"
         [title]="open() ? 'Összecsukás' : 'Kinyitás'"
         (click)="open.set(!open())"
      >
         <span class="cvh-heading">
            <span class="cvh-kind"><fa-icon [icon]="['fas', icon()]" />{{ heading() }}</span>
            <span class="cvh-period" [title]="range()">{{ period() }}</span>
         </span>
         <span class="collapse-chevron" aria-hidden="true"><fa-icon [icon]="['fas', 'chevron-down']" /></span>
      </button>
      <button
         type="button"
         class="cvh-refresh"
         title="Frissítés"
         aria-label="Frissítés"
         [disabled]="loading()"
         (click)="refresh.emit()"
      >
         <fa-icon [icon]="['fas', 'rotate']" [animation]="loading() ? 'spin' : undefined" />
         <span class="cvh-refresh-text">Frissítés</span>
      </button>
   `,
   styleUrl: './chat-vote-head.component.scss',
   imports: [FaIconComponent, UserBadgeComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatVoteHeadComponent {
   public readonly userId = input.required<string>();
   public readonly icon = input.required<IconName>();
   /** The kind of card: "Upvote-ok", "Kapott szavazatok", "Szavazatmérleg". */
   public readonly heading = input.required<string>();
   /** "elmúlt 5 óra", or the range itself for a fixed period. */
   public readonly period = input.required<string>();
   /** The whole range, as the period's tooltip. */
   public readonly range = input.required<string>();
   public readonly bodyId = input.required<string>();
   public readonly loading = input(false);
   public readonly open = model(true);
   public readonly refresh = output<void>();
   public readonly userOpened = output<string>();
}
