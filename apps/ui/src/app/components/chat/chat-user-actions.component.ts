import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { USER_ACTION_FORMS, mergeActions, userActionTarget } from '@app/helpers/chat-action.helper';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import type {
   ChatActionGroupMeta,
   ChatOutgoing,
   UserAction,
   UserActionId,
   UserActionsBlock,
} from '@app/types/chat.type';
import type { DisqusBlockType } from '@app/types/user.type';
import { ChatActionCardComponent } from './chat-action-card.component';

/** Display order; moderation last. */
const GROUPS: ChatActionGroupMeta[] = [
   { key: 'profile', title: 'Profil', icon: 'id-badge' },
   { key: 'comments', title: 'Kommentek', icon: 'comments' },
   { key: 'votes', title: 'Szavazatok', icon: 'square-poll-vertical' },
   { key: 'moderation', title: 'Moderáció', icon: 'shield-halved', tone: 'danger' },
];

/** `regorfrog` is the frog drawing (a CSS mask), not a Font Awesome icon. */
const ICONS: Record<UserActionId, IconName | 'regorfrog'> = {
   cadreSheet: 'id-card',
   images: 'images',
   heatmap: 'table-cells',
   wordCloud1: 'cloud',
   wordCloud7: 'cloud-sun',
   slidingWordCloud: 'film',
   lastComments: 'comment-dots',
   lastRegorings: 'regorfrog',
   votesCast: 'thumbs-up',
   votesReceived: 'inbox',
   voteBalance: 'scale-balanced',
   disqusBlock: 'ban',
   liftDisqusBlock: 'unlock',
};

const TONES: Partial<Record<UserActionId, 'success'>> = { liftDisqusBlock: 'success' };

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

/**
 * The `userActions` block, the answer to `/user`: the picked user's card (avatar, names, label, last seen, the Disqus
 * block in force) on the shared action card, with the actions and their parameters (`USER_ACTION_FORMS`).
 */
@Component({
   selector: 'regor-chat-user-actions',
   imports: [DatePipe, FaIconComponent, ProfilePictureDirective, FormatToNowPipe, ChatActionCardComponent],
   template: `
      @let u = block().user;
      <regor-chat-action-card
         [class.ua-deleted]="deleted()"
         [actions]="actions()"
         [groups]="groups"
         [forms]="forms"
         [icons]="icons"
         [tones]="tones"
         [target]="target()"
         [disabled]="disabled()"
         (chosen)="chosen.emit($event)"
      >
         <span class="ua-avatar" [class.ua-avatar-blocked]="activeBlock()">
            @if (!deleted() && u?.lastKnownNames?.userName) {
               <img [regorProfilePicture]="u!.lastKnownNames.userName" pictureTarget="SRC" alt="" />
            } @else {
               <fa-icon [icon]="['fas', deleted() ? 'trash' : 'user']" />
            }
         </span>
         <div class="ua-who">
            <strong class="ua-name">{{ block().name }}</strong>
            <div class="ua-meta">
               @if (u?.lastKnownNames?.userName; as username) {
                  <span>&#64;{{ username }}</span>
               }
               @if (u?.label; as label) {
                  <span class="ua-label">{{ label }}</span>
               }
               @if (lastSeen(); as seen) {
                  <span><fa-icon [icon]="['fas', 'clock']" />{{ seen | formatToNow }}</span>
               }
               @if (deleted()) {
                  <span><fa-icon [icon]="['fas', 'trash']" />Törölt</span>
               }
               @if (!u) {
                  <span>#{{ block().userId }}</span>
               }
            </div>
            @if (activeBlock(); as b) {
               <div class="ua-blocked">
                  <fa-icon [icon]="['fas', 'ban']" />{{ b.label }}
                  @if (b.until) {
                     <span>· eddig: {{ b.until | date: 'yyyy. MM. dd. HH:mm' }}</span>
                  } @else {
                     <span>· határozatlan</span>
                  }
               </div>
            }
         </div>
      </regor-chat-action-card>
   `,
   styles: `
      :host {
         display: block;
      }

      .ua-avatar {
         display: inline-flex;
         flex: none;
         align-items: center;
         justify-content: center;
         width: 3.2rem;
         height: 3.2rem;
         overflow: hidden;
         border-radius: 50%;
         background: rgba(var(--bs-primary-rgb), 0.14);
         box-shadow:
            0 0 0 2px var(--bs-body-bg),
            0 0 0 3.5px rgba(var(--bs-primary-rgb), 0.35);
         font-size: 1.1rem;

         img {
            width: 100%;
            height: 100%;
            object-fit: cover;
         }
      }

      .ua-avatar-blocked {
         box-shadow:
            0 0 0 2px var(--bs-body-bg),
            0 0 0 3.5px var(--bs-danger);
      }

      .ua-who {
         display: flex;
         flex-direction: column;
         gap: 0.2rem;
         min-width: 0;
      }

      .ua-name {
         overflow: hidden;
         font-size: 1rem;
         font-weight: 800;
         letter-spacing: -0.01em;
         text-overflow: ellipsis;
         white-space: nowrap;
      }

      .ua-deleted .ua-name {
         text-decoration: line-through;
      }

      .ua-meta {
         display: flex;
         flex-wrap: wrap;
         align-items: center;
         gap: 0.25rem 0.7rem;
         font-size: 0.72rem;
         font-weight: 600;
         opacity: 0.8;

         > span {
            display: inline-flex;
            align-items: center;
            gap: 0.3rem;
         }
      }

      .ua-label {
         padding: 0.05rem 0.5rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.3);
         border-radius: 999px;
         font-weight: 800;
      }

      .ua-blocked {
         display: inline-flex;
         flex-wrap: wrap;
         align-items: center;
         gap: 0.3rem;
         color: var(--bs-danger);
         font-size: 0.72rem;
         font-weight: 800;
      }

   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserActionsComponent {
   public readonly block = input.required<UserActionsBlock>();
   /** Set by the page while an answer is on its way. */
   public readonly disabled = input(false);
   /** The next turn of the same conversation. */
   public readonly chosen = output<ChatOutgoing>();

   protected readonly groups = GROUPS;
   protected readonly forms = USER_ACTION_FORMS;
   protected readonly icons = ICONS;
   protected readonly tones = TONES;

   protected readonly target = computed(() => userActionTarget(this.block()));
   /** With a days picker the two word cloud buttons are the same action: the 1-day one stays. */
   protected readonly actions = computed(() =>
      mergeActions(this.block().actions, [['wordCloud1', 'wordCloud7']]).sort(liftAfterBlock),
   );

   protected readonly deleted = computed(() => this.block().user?.status === 'DELETED');
   protected readonly lastSeen = computed(() => toDate(this.block().user?.lastSeen));
   protected readonly activeBlock = computed(() => {
      const block = this.block().user?.disqusBlocked;
      if (!block) return null;
      const until = toDate(block.until);
      if (until && until.getTime() < Date.now()) return null;
      return { label: BLOCK_LABELS[block.type] ?? block.type, until };
   });
}

/** Keeps the server's order, except that lifting a block sits right after the block. */
function liftAfterBlock(a: UserAction, b: UserAction): number {
   if (a.id === 'liftDisqusBlock' && b.id === 'disqusBlock') return 1;
   if (a.id === 'disqusBlock' && b.id === 'liftDisqusBlock') return -1;
   return 0;
}
