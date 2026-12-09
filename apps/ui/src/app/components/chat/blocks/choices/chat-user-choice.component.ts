import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import type { UserChoiceBlock, UserChoiceOption } from '@app/types/chat.type';

/**
 * The `userChoices` blocks of one answer: a name matched several users, so one card per candidate is offered. With
 * several blocks, the picks are collected and sent together, one per line, once every block has one. The picks leave
 * as a message; the option's `reply` is sent as is.
 */
@Component({
   selector: 'regor-chat-user-choice',
   imports: [FaIconComponent, ProfilePictureDirective, FormatToNowPipe],
   template: `
      @for (block of blocks(); track $index; let b = $index) {
         <div class="uc" role="group" [attr.aria-label]="'Melyik ' + block.query + '?'">
            @if (blocks().length > 1) {
               <span class="uc-query">{{ block.query }}</span>
            }
            <div class="uc-options">
               @for (option of block.options; track option.userId) {
                  <button
                     type="button"
                     class="uc-btn"
                     [class.uc-picked]="picks()[b] === option"
                     [class.uc-deleted]="option.user.status === 'DELETED'"
                     [attr.aria-pressed]="picks()[b] === option"
                     [disabled]="disabled() || sent()"
                     (click)="choose(b, option)"
                  >
                     <span class="uc-avatar">
                        @if (option.user.status !== 'DELETED' && option.user.lastKnownNames?.userName) {
                           <img
                              [regorProfilePicture]="option.user.lastKnownNames.userName"
                              pictureTarget="SRC"
                              loading="lazy"
                              alt=""
                           />
                        } @else {
                           <fa-icon [icon]="['fas', option.user.status === 'DELETED' ? 'trash' : 'user']" />
                        }
                     </span>
                     <span class="uc-text">
                        <strong class="uc-name">{{ label(block, option) }}</strong>
                        <small class="uc-meta">
                           @if (option.username) {
                              <span>&#64;{{ option.username }}</span>
                           }
                           @if (lastSeen(option); as seen) {
                              <span>{{ seen | formatToNow }}</span>
                           }
                        </small>
                     </span>
                  </button>
               }
            </div>
         </div>
      }
   `,
   styles: `
      :host {
         display: flex;
         flex-direction: column;
         gap: 0.75rem;
         margin-top: 0.75rem;
      }

      .uc {
         display: flex;
         flex-direction: column;
         gap: 0.4rem;
      }

      .uc-query {
         font-size: 0.75rem;
         font-weight: 700;
         opacity: 0.7;
      }

      .uc-options {
         display: flex;
         flex-wrap: wrap;
         gap: 0.5rem;
      }

      .uc-btn {
         display: inline-flex;
         align-items: center;
         gap: 0.6rem;
         min-height: 2.8rem;
         max-width: 100%;
         padding: 0.35rem 0.9rem 0.35rem 0.4rem;
         border: 1px solid var(--hairline);
         border-radius: 999px;
         background: var(--tint);
         color: inherit;
         text-align: left;
         cursor: pointer;

         &:hover:not(:disabled) {
            background: var(--tint-strong);
         }

         &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
         }

         &.uc-picked {
            border-color: var(--bs-primary);
            background: var(--tint-strong);
            opacity: 1;
         }

         &.uc-deleted .uc-name {
            text-decoration: line-through;
         }
      }

      .uc-avatar {
         display: inline-flex;
         flex: 0 0 auto;
         align-items: center;
         justify-content: center;
         width: 2rem;
         height: 2rem;
         overflow: hidden;
         border-radius: 50%;
         background: rgba(var(--bs-primary-rgb), 0.14);
         font-size: 0.75rem;

         img {
            width: 100%;
            height: 100%;
            object-fit: cover;
         }
      }

      .uc-text {
         display: flex;
         flex-direction: column;
         min-width: 0;
      }

      .uc-name {
         overflow: hidden;
         color: var(--bs-primary);
         font-size: 0.8rem;
         text-overflow: ellipsis;
         white-space: nowrap;
      }

      .uc-meta {
         display: flex;
         flex-wrap: wrap;
         gap: 0 0.6rem;
         font-size: 0.68rem;
         opacity: 0.75;
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserChoiceComponent {
   public readonly blocks = input.required<UserChoiceBlock[]>();
   /** Set by the page when the choice can no longer be made (a later message exists, or an answer is streaming). */
   public readonly disabled = input(false);
   /** The message to send as the next turn of the same conversation. */
   public readonly chosen = output<string>();

   /** The pick of each block, by index; reset when the blocks change. */
   protected readonly picks = linkedSignal<(UserChoiceOption | null)[]>(() => this.blocks().map(() => null));
   /** Once the picks left, every block stays disabled, so the same answer is not sent twice. */
   protected readonly sent = linkedSignal<boolean>(() => this.blocks() && false);
   private readonly complete = computed(() => this.picks().every((pick) => pick !== null));

   /** `customName (displayName)`, else the matching other name `(displayName)`, else the Disqus name. */
   protected label(block: UserChoiceBlock, option: UserChoiceOption): string {
      const query = block.query.toLowerCase();
      const others = option.user.otherNames ?? [];
      const main = option.user.customName || others.find((n) => n.toLowerCase().includes(query)) || others[0];
      const disqus = option.displayName ?? option.username ?? option.userId;
      return main && main !== disqus ? `${main} (${disqus})` : disqus;
   }

   protected lastSeen(option: UserChoiceOption): Date | null {
      const value = option.user.lastSeen;
      if (!value) return null;
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : date;
   }

   protected choose(index: number, option: UserChoiceOption): void {
      if (this.disabled() || this.sent()) return;
      this.picks.update((picks) => picks.map((pick, i) => (i === index ? option : pick)));
      if (!this.complete()) return;
      this.sent.set(true);
      this.chosen.emit(this.picks().map((pick) => pick!.reply).join('\n'));
   }
}
