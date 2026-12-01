import { ChangeDetectionStrategy, Component, input, linkedSignal, output, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { DisqusBlockChoiceBlock } from '@app/types/chat.type';
import type { DisqusBlockType } from '@app/types/user.type';
import { ChatUserProfileComponent } from './chat-user-profile.component';

const LABELS: Record<DisqusBlockType, string> = {
   SMALL: 'Kisblokk',
   MEDIUM: 'Középblokk',
   LARGE: 'Nagyblokk',
   MEGA: 'Megablokk',
};

/**
 * A `disqusBlockChoices` block: the user asked to block someone without naming how long, so one button per block type
 * is offered. The choice leaves as a message; nothing is blocked from here.
 */
@Component({
   selector: 'regor-chat-disqus-block-choice',
   imports: [FaIconComponent, ChatUserProfileComponent],
   template: `
      <regor-chat-user-profile [userId]="block().userId" (activeBlock)="active.set($event)" />
      <div class="bc">
         @for (option of block().options; track option) {
            <button
               type="button"
               class="bc-btn"
               [disabled]="disabled() || sent() || active() === option"
               [title]="active() === option ? 'Már aktív' : ''"
               (click)="choose(option)"
            >
               <fa-icon [icon]="['fas', 'ban']" />{{ labels[option] }}
            </button>
         }
      </div>
   `,
   styles: `
      :host {
         display: block;
         margin-top: 0.75rem;
      }

      .bc {
         display: flex;
         flex-wrap: wrap;
         align-items: center;
         gap: 0.5rem;
      }

      .bc-btn {
         display: inline-flex;
         align-items: center;
         gap: 0.4rem;
         min-height: 2.4rem;
         padding: 0.3rem 0.95rem;
         border: 1px solid var(--hairline);
         border-radius: 999px;
         background: var(--tint);
         color: var(--bs-primary);
         font-size: 0.78rem;
         font-weight: 700;
         cursor: pointer;

         &:hover:not(:disabled) {
            background: var(--tint-strong);
         }

         &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
         }
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatDisqusBlockChoiceComponent {
   public readonly block = input.required<DisqusBlockChoiceBlock>();
   /** Set by the page when the choice can no longer be made (a later message exists, or an answer is streaming). */
   public readonly disabled = input(false);
   /** The message to send as the next turn of the same conversation. */
   public readonly chosen = output<string>();

   protected readonly labels = LABELS;
   /** Once a choice left, the block stays disabled, so the same block is not applied twice. */
   protected readonly sent = linkedSignal<boolean>(() => this.block() && false);

   /** The block type already in force on the user, as the profile reports it; that one cannot be chosen again. */
   protected readonly active = signal<DisqusBlockType | null>(null);

   protected choose(option: DisqusBlockType): void {
      if (this.disabled() || this.sent() || this.active() === option) return;
      this.sent.set(true);
      this.chosen.emit(`Disqus blokk ${option} a(z) ${this.block().userId} felhasználónak`);
   }
}
