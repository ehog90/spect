import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { BackfillChoiceBlock, BackfillKind } from '@app/types/chat.type';

const LABELS: Record<BackfillKind, string> = {
   comments: 'Kommentek',
   users: 'Felhasználók',
};

const ICONS = { comments: 'comments', users: 'users' } as const;

/** The message that stands for the choice, sent as the next turn as if the user had typed it. */
const MESSAGES: Record<BackfillKind, (hours: number) => string> = {
   comments: (hours) => `Komment backfill ${hours} órára`,
   users: (hours) => `Felhasználói backfill ${hours} órára`,
};

const MIN_HOURS = 1;
const MAX_HOURS = 8760;

/**
 * A `backfillChoices` block: the user said "backfill" without a kind, so one button per kind is offered, and the hours
 * can be set when none was named. The choice leaves as a message; nothing is started from here.
 */
@Component({
   selector: 'regor-chat-backfill-choice',
   imports: [FormsModule, FaIconComponent],
   template: `
      <div class="bc">
         <label class="bc-hours">
            <span>Órák száma</span>
            <input
               type="number"
               inputmode="numeric"
               [min]="minHours"
               [max]="maxHours"
               step="1"
               [ngModel]="hours()"
               (ngModelChange)="hours.set($event)"
               [disabled]="disabled() || sent()"
            />
         </label>
         @for (option of block().options; track option) {
            <button type="button" class="bc-btn" [disabled]="!valid() || disabled() || sent()" (click)="choose(option)">
               <fa-icon [icon]="['fas', icons[option]]" />{{ labels[option] }}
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

      .bc-hours {
         display: inline-flex;
         align-items: center;
         gap: 0.5rem;
         font-size: 0.8rem;
         font-weight: 600;

         input {
            width: 5.5rem;
            min-height: 2.4rem;
            padding: 0.3rem 0.6rem;
            border: 1px solid var(--hairline);
            border-radius: 0.6rem;
            background: var(--tint);
            color: inherit;
            font: inherit;
         }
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
export class ChatBackfillChoiceComponent {
   public readonly block = input.required<BackfillChoiceBlock>();
   /** Set by the page when the choice can no longer be made (a later message exists, or an answer is streaming). */
   public readonly disabled = input(false);
   /** The message to send as the next turn of the same conversation. */
   public readonly chosen = output<string>();

   protected readonly labels = LABELS;
   protected readonly icons = ICONS;
   protected readonly minHours = MIN_HOURS;
   protected readonly maxHours = MAX_HOURS;

   protected readonly hours = linkedSignal<number | null>(() => this.block().hours);
   /** Once a choice left, the block stays disabled, so the same backfill is not started twice. */
   protected readonly sent = linkedSignal<boolean>(() => this.block() && false);
   protected readonly valid = computed(() => {
      const hours = this.hours();
      return hours !== null && Number.isInteger(hours) && hours >= MIN_HOURS && hours <= MAX_HOURS;
   });

   protected choose(option: BackfillKind): void {
      const hours = this.hours();
      if (hours === null || !this.valid() || this.disabled() || this.sent()) return;
      this.sent.set(true);
      this.chosen.emit(MESSAGES[option](hours));
   }
}
