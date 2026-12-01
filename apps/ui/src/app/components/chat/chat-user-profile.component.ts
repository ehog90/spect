import { ChangeDetectionStrategy, Component, computed, effect, model, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { WithUserStatus } from '@app/mixins/with-user-status';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import type { DisqusBlockType } from '@app/types/user.type';

const BLOCK_LABELS: Record<DisqusBlockType, string> = {
   SMALL: 'Kisblokk',
   MEDIUM: 'Középblokk',
   LARGE: 'Nagyblokk',
   MEGA: 'Megablokk',
};

function toDate(value: Date | string | null | undefined): Date | null {
   if (!value) return null;
   const date = new Date(value);
   return Number.isNaN(date.getTime()) ? null : date;
}

/** A compact profile of one user, loaded by ID: who an action of the chat (a Disqus block) is about. */
@Component({
   selector: 'regor-chat-user-profile',
   imports: [DatePipe, FaIconComponent, ProfilePictureDirective, FormatToNowPipe],
   template: `
      @let user = userStatus();
      <div class="up" [class.up-deleted]="isUserDeleted()">
         <span class="up-avatar">
            @if (!user) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
            } @else if (!isUserDeleted() && user.lastKnownNames?.userName) {
               <img [regorProfilePicture]="user.lastKnownNames.userName" pictureTarget="SRC" alt="" />
            } @else {
               <fa-icon [icon]="['fas', isUserDeleted() ? 'trash' : 'user']" />
            }
         </span>
         @if (user) {
            <span class="up-text">
               <strong class="up-name">{{ name() }}</strong>
               <small class="up-meta">
                  @if (user.lastKnownNames?.userName) {
                     <span>&#64;{{ user.lastKnownNames.userName }}</span>
                  }
                  @if (joined(); as date) {
                     <span>Csatlakozott: {{ date | date: 'yyyy. MM. dd.' }}</span>
                  }
                  @if (lastSeen(); as date) {
                     <span>Utoljára: {{ date | formatToNow }}</span>
                  }
                  @if (isUserDeleted()) {
                     <span class="up-icon"><fa-icon [icon]="['fas', 'trash']" />Törölt</span>
                  }
               </small>
               @if (currentBlock(); as block) {
                  <small class="up-block">
                     <fa-icon [icon]="['fas', 'ban']" />{{ block.label }}
                     @if (block.until) {
                        <span>eddig: {{ block.until | date: 'yyyy. MM. dd. HH:mm' }}</span>
                     }
                  </small>
               }
            </span>
         } @else {
            <span class="up-text up-loading">{{ userId() }}</span>
         }
      </div>
   `,
   styles: `
      :host {
         display: block;
         margin-bottom: 0.6rem;
      }

      .up {
         display: inline-flex;
         align-items: center;
         gap: 0.7rem;
         max-width: 100%;
         padding: 0.45rem 0.9rem 0.45rem 0.45rem;
         border: 1px solid var(--hairline);
         border-radius: 0.9rem;
         background: var(--tint);
      }

      .up-avatar {
         display: inline-flex;
         flex: 0 0 auto;
         align-items: center;
         justify-content: center;
         width: 2.6rem;
         height: 2.6rem;
         overflow: hidden;
         border-radius: 50%;
         background: rgba(var(--bs-primary-rgb), 0.14);
         font-size: 0.9rem;

         img {
            width: 100%;
            height: 100%;
            object-fit: cover;
         }
      }

      .up-text {
         display: flex;
         flex-direction: column;
         gap: 0.1rem;
         min-width: 0;
      }

      .up-loading {
         font-size: 0.75rem;
         opacity: 0.6;
      }

      .up-name {
         overflow: hidden;
         color: var(--bs-primary);
         font-size: 0.85rem;
         text-overflow: ellipsis;
         white-space: nowrap;
      }

      .up-deleted .up-name {
         text-decoration: line-through;
      }

      .up-meta {
         display: flex;
         flex-wrap: wrap;
         gap: 0 0.7rem;
         font-size: 0.7rem;
         opacity: 0.75;
      }

      .up-icon,
      .up-block {
         display: inline-flex;
         align-items: center;
         gap: 0.3rem;
      }

      .up-block {
         flex-wrap: wrap;
         color: var(--bs-danger);
         font-size: 0.7rem;
         font-weight: 700;
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserProfileComponent extends WithUserStatus {
   public override readonly userId = model.required<string>();

   protected readonly name = computed(() => {
      const user = this.userStatus();
      const display = user?.lastKnownNames?.displayName || user?.lastKnownNames?.userName || this.userId();
      return user?.customName && user.customName !== display ? `${user.customName} (${display})` : display;
   });
   protected readonly joined = computed(() => toDate(this.userStatus()?.joinDate));
   protected readonly lastSeen = computed(() => toDate(this.userStatus()?.lastSeen));
   /** The Disqus block in force, if any: shown so the user sees what the new block replaces. */
   protected readonly currentBlock = computed(() => {
      const block = this.userStatus()?.disqusBlocked;
      if (!block) return null;
      const until = toDate(block.until);
      if (until && until.getTime() < Date.now()) return null;
      return { type: block.type, label: BLOCK_LABELS[block.type] ?? block.type, until };
   });

   /** The block type in force, once the user is loaded; `null` when none is. */
   public readonly activeBlock = output<DisqusBlockType | null>();

   constructor() {
      super();
      effect(() => {
         if (!this.userStatus()) return;
         this.activeBlock.emit(this.currentBlock()?.type ?? null);
      });
   }
}
