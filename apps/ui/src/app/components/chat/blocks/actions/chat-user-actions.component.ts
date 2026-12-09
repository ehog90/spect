import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { USER_ACTION_FORMS, mergeActions, userActionTarget } from '@app/helpers/chat-action.helper';
import { activeDisqusBlock } from '@helpers/disqus-block.helper';
import { CommentBlockChipComponent } from '@components/comment/comment-block-chip/comment-block-chip.component';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import type {
   ChatActionGroupMeta,
   ChatOutgoing,
   UserAction,
   UserActionId,
   UserActionsBlock,
} from '@app/types/chat.type';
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
   triangulation: 'draw-polygon',
   votesCast: 'thumbs-up',
   votesReceived: 'inbox',
   voteBalance: 'scale-balanced',
   disqusBlock: 'ban',
   liftDisqusBlock: 'unlock',
};

const TONES: Partial<Record<UserActionId, 'success'>> = { liftDisqusBlock: 'success' };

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
   imports: [
      FaIconComponent,
      ProfilePictureDirective,
      FormatToNowPipe,
      ChatActionCardComponent,
      CommentBlockChipComponent,
   ],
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
         <span class="ua-avatar">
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
            @if (activeBlock()) {
               <regor-comment-block-chip [disqusBlock]="u?.disqusBlocked" />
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

      // Phones (the card's width): a smaller avatar, and a long name on up to two lines instead of cut off.
      @container (max-width: 30rem) {
         .ua-avatar {
            width: 2.6rem;
            height: 2.6rem;
            font-size: 0.95rem;
         }

         .ua-name {
            display: -webkit-box;
            font-size: 0.92rem;
            line-height: 1.2;
            white-space: normal;
            overflow-wrap: anywhere;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 2;
            line-clamp: 2;
         }

         .ua-meta {
            gap: 0.15rem 0.55rem;
            font-size: 0.68rem;
         }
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
      withTriangulation(mergeActions(this.block().actions, [['wordCloud1', 'wordCloud7']])).sort(liftAfterBlock),
   );

   protected readonly deleted = computed(() => this.block().user?.status === 'DELETED');
   protected readonly lastSeen = computed(() => toDate(this.block().user?.lastSeen));
   protected readonly activeBlock = computed(() => activeDisqusBlock(this.block().user?.disqusBlocked));
}

/** The triangulation is offered on every user, with the comments, also when the server does not list it. */
function withTriangulation(actions: UserAction[]): UserAction[] {
   if (actions.some((a) => a.id === 'triangulation')) return actions;
   const triangulation: UserAction = {
      id: 'triangulation',
      group: 'comments',
      label: 'Háromszögelés',
      message: 'Dolgozd fel a felhasználó kommentjeit, és a bennük említett helyeket háromszögeld be a térképen.',
   };
   // Right after the last of the comment actions; the groups are drawn in their own order either way.
   const at = actions.map((a) => a.group).lastIndexOf('comments');
   return at === -1 ? [...actions, triangulation] : [...actions.slice(0, at + 1), triangulation, ...actions.slice(at + 1)];
}

/** Keeps the server's order, except that lifting a block sits right after the block. */
function liftAfterBlock(a: UserAction, b: UserAction): number {
   if (a.id === 'liftDisqusBlock' && b.id === 'disqusBlock') return 1;
   if (a.id === 'disqusBlock' && b.id === 'liftDisqusBlock') return -1;
   return 0;
}
