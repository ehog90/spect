import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import type { UserAction, UserActionGroup, UserActionId, UserActionsBlock } from '@app/types/chat.type';
import type { DisqusBlockType } from '@app/types/user.type';

type GroupMeta = { key: UserActionGroup | 'other'; title: string; icon: IconName };

/** Display order; moderation last. Groups this UI does not know yet land in "Egyéb", before moderation. */
const GROUPS: GroupMeta[] = [
   { key: 'profile', title: 'Profil', icon: 'id-badge' },
   { key: 'comments', title: 'Kommentek', icon: 'comments' },
   { key: 'votes', title: 'Szavazatok', icon: 'square-poll-vertical' },
   { key: 'other', title: 'Egyéb', icon: 'ellipsis' },
   { key: 'moderation', title: 'Moderáció', icon: 'shield-halved' },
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
 * The `userActions` block, the answer to `/user`: the picked user's card and the actions on them, grouped. An action
 * leaves as the next message of the conversation (its `message`, as is), and Claude does it like a typed request.
 * The messages name the user by ID, so the block stays usable after a pick: every action used is ticked.
 */
@Component({
   selector: 'regor-chat-user-actions',
   imports: [DatePipe, FaIconComponent, ProfilePictureDirective, FormatToNowPipe],
   template: `
      @let u = block().user;
      <article class="ua" [class.ua-deleted]="deleted()" [attr.aria-label]="block().name">
         <header class="ua-head">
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
         </header>

         <div class="ua-groups">
            @for (group of groups(); track group.key) {
               <section class="ua-group" [class.ua-mod]="group.key === 'moderation'">
                  <h4 class="ua-group-title"><fa-icon [icon]="['fas', group.icon]" />{{ group.title }}</h4>
                  <div class="ua-grid">
                     @for (action of group.actions; track action.id) {
                        @let done = used().has(action.id);
                        <button
                           type="button"
                           class="ua-btn"
                           [class.ua-used]="done"
                           [class.ua-lift]="action.id === 'liftDisqusBlock'"
                           [attr.data-action]="action.id"
                           [disabled]="disabled()"
                           (click)="choose(action)"
                        >
                           <span class="ua-btn-icon">
                              @if (done) {
                                 <fa-icon [icon]="['fas', 'check']" />
                              } @else if (icon(action) === 'regorfrog') {
                                 <span class="ua-frog" aria-hidden="true"></span>
                              } @else {
                                 <fa-icon [icon]="['fas', icon(action)]" />
                              }
                           </span>
                           <span class="ua-btn-label">{{ action.label }}</span>
                        </button>
                     }
                  </div>
               </section>
            }
         </div>
      </article>
   `,
   styles: `
      :host {
         display: block;
         margin-top: 0.85rem;
         container-type: inline-size;
      }

      .ua {
         display: flex;
         flex-direction: column;
         gap: 0.9rem;
         padding: 0.9rem;
         border: 1px solid var(--hairline);
         border-radius: 1.25rem;
         background:
            radial-gradient(120% 80% at 0% 0%, rgba(var(--bs-primary-rgb), 0.09), transparent 60%),
            var(--tint);
         animation: ua-in 0.25s ease both;
      }

      @keyframes ua-in {
         from {
            opacity: 0;
            translate: 0 0.4rem;
         }
      }

      .ua-head {
         display: flex;
         align-items: center;
         gap: 0.8rem;
         min-width: 0;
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

      // One group a row: the heading, then its buttons flowing on as many lines as they need.
      .ua-groups {
         display: flex;
         flex-direction: column;
         gap: 0.85rem;
         padding-top: 0.85rem;
         border-top: 1px solid var(--hairline);
      }

      .ua-group {
         display: flex;
         flex-direction: column;
         gap: 0.5rem;
         min-width: 0;
      }

      .ua-group-title {
         display: flex;
         align-items: center;
         gap: 0.4rem;
         margin: 0;
         font-size: 0.66rem;
         font-weight: 800;
         letter-spacing: 0.07em;
         text-transform: uppercase;
         opacity: 0.6;
      }

      .ua-grid {
         display: flex;
         flex-wrap: wrap;
         gap: 0.45rem;
      }

      .ua-btn {
         display: flex;
         align-items: center;
         gap: 0.55rem;
         min-width: 0;
         min-height: 2.75rem;
         padding: 0.35rem 0.75rem 0.35rem 0.35rem;
         border: 1px solid var(--hairline);
         border-radius: 0.85rem;
         background: color-mix(in srgb, var(--bs-body-bg) 70%, transparent);
         color: var(--bs-primary);
         font-size: 0.78rem;
         font-weight: 700;
         line-height: 1.2;
         text-align: left;
         cursor: pointer;
         -webkit-tap-highlight-color: transparent;
         transition:
            background 0.15s ease,
            border-color 0.15s ease,
            transform 0.12s ease;

         &:hover:not(:disabled) {
            border-color: rgba(var(--bs-primary-rgb), 0.35);
            background: var(--tint-strong);
         }

         &:active:not(:disabled) {
            transform: scale(0.97);
         }

         &:focus-visible {
            outline: 2px solid var(--bs-primary);
            outline-offset: 2px;
         }

         &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
         }
      }

      .ua-btn-icon {
         display: inline-flex;
         flex: none;
         align-items: center;
         justify-content: center;
         width: 1.95rem;
         height: 1.95rem;
         border-radius: 0.6rem;
         background: rgba(var(--bs-primary-rgb), 0.1);
         font-size: 0.8rem;
      }

      .ua-btn-label {
         min-width: 0;
         white-space: nowrap;
      }

      .ua-used .ua-btn-icon {
         background: var(--bs-primary);
         color: var(--bs-body-bg);
      }

      .ua-frog {
         display: inline-block;
         width: 1.1em;
         height: 1.1em;
         background: currentColor;
         mask: url('/assets/regorfrog.svg') center / contain no-repeat;
      }

      .ua-mod {
         .ua-btn {
            border-color: color-mix(in srgb, var(--bs-danger) 35%, transparent);
            color: var(--bs-danger);

            &:hover:not(:disabled) {
               background: color-mix(in srgb, var(--bs-danger) 12%, transparent);
            }
         }

         .ua-btn-icon {
            background: color-mix(in srgb, var(--bs-danger) 14%, transparent);
         }

         .ua-used .ua-btn-icon {
            background: var(--bs-danger);
            color: var(--bs-body-bg);
         }

         .ua-lift {
            border-color: color-mix(in srgb, var(--bs-success) 40%, transparent);
            color: var(--bs-success);

            .ua-btn-icon {
               background: color-mix(in srgb, var(--bs-success) 14%, transparent);
            }
         }
      }

      // Wide: the heading in a column of its own on the left, the buttons beside it.
      @container (min-width: 40rem) {
         .ua-group {
            display: grid;
            grid-template-columns: 8.5rem minmax(0, 1fr);
            align-items: start;
            gap: 1rem;
         }

         .ua-group-title {
            min-height: 2.75rem;
         }
      }

      // Phones: two buttons a row, the same width, big enough for a thumb; long labels wrap.
      @container (max-width: 30rem) {
         .ua {
            padding: 0.75rem;
         }

         .ua-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
         }

         .ua-btn {
            min-height: 3rem;
         }

         .ua-btn-label {
            white-space: normal;
            overflow-wrap: anywhere;
         }
      }

      @media (prefers-reduced-motion: reduce) {
         .ua {
            animation: none;
         }

         .ua-btn {
            transition: none;
         }
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatUserActionsComponent {
   public readonly block = input.required<UserActionsBlock>();
   /** Set by the page while an answer is on its way. */
   public readonly disabled = input(false);
   /** The message to send as the next turn of the same conversation. */
   public readonly chosen = output<string>();

   /** The actions already sent from this block; reset when the block changes. */
   protected readonly used = linkedSignal<UserActionsBlock, ReadonlySet<UserActionId>>({
      source: this.block,
      computation: () => new Set(),
   });

   protected readonly deleted = computed(() => this.block().user?.status === 'DELETED');
   protected readonly lastSeen = computed(() => toDate(this.block().user?.lastSeen));
   protected readonly activeBlock = computed(() => {
      const block = this.block().user?.disqusBlocked;
      if (!block) return null;
      const until = toDate(block.until);
      if (until && until.getTime() < Date.now()) return null;
      return { label: BLOCK_LABELS[block.type] ?? block.type, until };
   });

   protected readonly groups = computed(() => {
      const known = new Set(GROUPS.map((g) => g.key));
      return GROUPS.map((g) => ({
         ...g,
         actions: this.block()
            .actions.filter((a) => (known.has(a.group) ? a.group === g.key : g.key === 'other'))
            .sort(liftAfterBlock),
      })).filter((g) => g.actions.length > 0);
   });

   protected icon(action: UserAction): IconName | 'regorfrog' {
      return ICONS[action.id] ?? 'bolt';
   }

   protected choose(action: UserAction): void {
      if (this.disabled()) return;
      this.used.update((used) => new Set(used).add(action.id));
      this.chosen.emit(action.message);
   }
}

/** Keeps the server's order, except that lifting a block sits right after the block. */
function liftAfterBlock(a: UserAction, b: UserAction): number {
   if (a.id === 'liftDisqusBlock' && b.id === 'disqusBlock') return 1;
   if (a.id === 'disqusBlock' && b.id === 'liftDisqusBlock') return -1;
   return 0;
}
