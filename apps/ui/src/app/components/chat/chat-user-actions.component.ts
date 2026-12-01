import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { USER_ACTION_FORMS, userActionDefaults, userActionMessage } from '@app/helpers/chat-user-action.helper';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import type {
   UserAction,
   UserActionForm,
   UserActionGroup,
   UserActionId,
   UserActionsBlock,
} from '@app/types/chat.type';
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
 * leaves as the next message of the conversation, and Claude does it like a typed request. An action with parameters
 * (days, count, period…, see `USER_ACTION_FORMS`) opens them under its group first, and the message carries the
 * picked values; any other is sent with the server's `message`, as is.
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
                        @let form = formOf(action);
                        <button
                           type="button"
                           class="ua-btn"
                           [class.ua-used]="done"
                           [class.ua-open]="open() === action.id"
                           [class.ua-lift]="action.id === 'liftDisqusBlock'"
                           [attr.data-action]="action.id"
                           [attr.aria-expanded]="form ? open() === action.id : null"
                           [attr.aria-controls]="form ? formId : null"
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
                           <span class="ua-btn-label">{{ form?.label ?? action.label }}</span>
                           @if (form) {
                              <fa-icon class="ua-btn-more" [icon]="['fas', 'sliders']" />
                           }
                        </button>
                     }
                  </div>
                  @if (openForm(); as o) {
                     @if (o.group === group.key) {
                        <div class="ua-form" role="group" [id]="formId" [attr.aria-label]="o.label">
                           <div class="ua-form-head">
                              <span class="ua-form-title">
                                 <fa-icon [icon]="['fas', o.icon === 'regorfrog' ? 'frog' : o.icon]" />{{ o.label }}
                              </span>
                              <button type="button" class="ua-close" aria-label="Bezárás" (click)="close()">
                                 <fa-icon [icon]="['fas', 'xmark']" />
                              </button>
                           </div>
                           @for (param of o.form.params; track param.key) {
                              <div class="ua-param">
                                 <span class="ua-param-label" [id]="formId + '-' + param.key">{{ param.label }}</span>
                                 <div class="ua-chips" role="group" [attr.aria-labelledby]="formId + '-' + param.key">
                                    @for (option of param.options; track option.value) {
                                       @let on = values()[param.key] === option.value;
                                       <button
                                          type="button"
                                          class="ua-chip"
                                          [class.ua-chip-on]="on"
                                          [attr.aria-pressed]="on"
                                          (click)="pick(param.key, option.value)"
                                       >
                                          {{ option.label }}
                                       </button>
                                    }
                                 </div>
                              </div>
                           }
                           <div class="ua-form-foot">
                              <button type="button" class="ua-send" [disabled]="disabled()" (click)="submit()">
                                 <fa-icon [icon]="['fas', 'paper-plane']" />Mehet
                              </button>
                           </div>
                        </div>
                     }
                  }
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

      .ua-btn-more {
         margin-left: auto;
         padding-left: 0.15rem;
         font-size: 0.7rem;
         opacity: 0.55;
      }

      .ua-open {
         border-color: currentColor;
         background: var(--tint-strong);
      }

      // The parameters of the open action, under its group's buttons (beside the heading column when wide).
      .ua-form {
         display: flex;
         flex-direction: column;
         gap: 0.75rem;
         width: 100%;
         max-width: 34rem;
         padding: 0.75rem 0.85rem 0.85rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.3);
         border-radius: 1rem;
         background: color-mix(in srgb, var(--bs-body-bg) 80%, transparent);
         animation: ua-in 0.2s ease both;
      }

      .ua-form-head {
         display: flex;
         align-items: center;
         justify-content: space-between;
         gap: 0.5rem;
      }

      .ua-form-title {
         display: flex;
         align-items: center;
         gap: 0.45rem;
         min-width: 0;
         color: var(--bs-primary);
         font-size: 0.82rem;
         font-weight: 800;
      }

      .ua-close {
         display: inline-flex;
         flex: none;
         align-items: center;
         justify-content: center;
         width: 2rem;
         height: 2rem;
         margin: -0.3rem -0.4rem -0.3rem 0;
         border: 0;
         border-radius: 50%;
         background: transparent;
         color: inherit;
         opacity: 0.6;
         cursor: pointer;

         &:hover {
            background: var(--tint-strong);
            opacity: 1;
         }

         &:focus-visible {
            outline: 2px solid var(--bs-primary);
            outline-offset: 1px;
         }
      }

      // Label on the left, the segmented picker beside it.
      .ua-param {
         display: grid;
         grid-template-columns: 5.5rem minmax(0, 1fr);
         align-items: center;
         gap: 0.6rem;
         min-width: 0;
      }

      .ua-param-label {
         font-size: 0.66rem;
         font-weight: 800;
         letter-spacing: 0.06em;
         text-transform: uppercase;
         opacity: 0.6;
      }

      // One track, every option the same width.
      .ua-chips {
         display: grid;
         grid-auto-columns: minmax(0, 1fr);
         grid-auto-flow: column;
         gap: 2px;
         padding: 3px;
         border: 1px solid var(--hairline);
         border-radius: 0.8rem;
         background: var(--tint);
      }

      .ua-chip {
         min-width: 0;
         min-height: 2.1rem;
         padding: 0.2rem 0.45rem;
         border: 0;
         border-radius: 0.6rem;
         background: transparent;
         color: var(--bs-primary);
         font-size: 0.76rem;
         font-weight: 700;
         white-space: nowrap;
         cursor: pointer;
         -webkit-tap-highlight-color: transparent;
         transition:
            background 0.15s ease,
            color 0.15s ease;

         &:hover {
            background: var(--tint-strong);
         }

         &:focus-visible {
            outline: 2px solid var(--bs-primary);
            outline-offset: 1px;
         }
      }

      .ua-chip-on,
      .ua-chip-on:hover {
         background: var(--bs-primary);
         color: var(--bs-body-bg);
         box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
      }

      .ua-form-foot {
         display: flex;
         justify-content: flex-end;
      }

      .ua-send {
         display: inline-flex;
         align-items: center;
         justify-content: center;
         gap: 0.45rem;
         min-height: 2.4rem;
         padding: 0.35rem 1.2rem;
         border: 1px solid var(--bs-primary);
         border-radius: 999px;
         background: var(--bs-primary);
         color: var(--bs-body-bg);
         font-size: 0.78rem;
         font-weight: 800;
         cursor: pointer;

         &:focus-visible {
            outline: 2px solid var(--bs-primary);
            outline-offset: 2px;
         }

         &:disabled {
            opacity: 0.5;
            cursor: not-allowed;
         }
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

         .ua-form {
            grid-column: 2;
         }
      }

      // Narrow: the label above its picker; the options wrap in even columns.
      @container (max-width: 34rem) {
         .ua-form {
            max-width: none;
         }

         .ua-param {
            grid-template-columns: minmax(0, 1fr);
            gap: 0.35rem;
         }

         .ua-chips {
            grid-auto-flow: row;
            grid-template-columns: repeat(auto-fit, minmax(3.4rem, 1fr));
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

         .ua-send {
            width: 100%;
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
      // With a days picker the two word cloud buttons are the same action: keep the 1-day one.
      const actions = this.block().actions;
      const merged = actions.some((a) => a.id === 'wordCloud1')
         ? actions.filter((a) => a.id !== 'wordCloud7')
         : actions;
      return GROUPS.map((g) => ({
         ...g,
         actions: merged
            .filter((a) => (known.has(a.group) ? a.group === g.key : g.key === 'other'))
            .sort(liftAfterBlock),
      })).filter((g) => g.actions.length > 0);
   });

   /** The action whose parameters are open; one at a time, closed when the block changes. */
   protected readonly open = linkedSignal<UserActionsBlock, UserActionId | null>({
      source: this.block,
      computation: () => null,
   });
   /** The picked values of the open action, by parameter key. */
   protected readonly values = signal<Record<string, string>>({});

   protected readonly formId = `ua-form-${nextId++}`;

   protected readonly openForm = computed(() => {
      const id = this.open();
      const action = id ? this.block().actions.find((a) => a.id === id) : undefined;
      const form = action ? this.formOf(action) : null;
      if (!action || !form) return null;
      const group = GROUPS.some((g) => g.key === action.group) ? action.group : 'other';
      return { action, form, group, label: form.label ?? action.label, icon: this.icon(action) };
   });

   protected icon(action: UserAction): IconName | 'regorfrog' {
      return ICONS[action.id] ?? 'bolt';
   }

   protected formOf(action: UserAction): UserActionForm | null {
      return USER_ACTION_FORMS[action.id] ?? null;
   }

   /** An action with parameters opens (or closes) them; any other is sent at once. */
   protected choose(action: UserAction): void {
      if (this.disabled()) return;
      const form = this.formOf(action);
      if (form) {
         if (this.open() === action.id) {
            this.close();
         } else {
            this.values.set(userActionDefaults(form));
            this.open.set(action.id);
         }
         return;
      }
      this.send(action.id, action.message);
   }

   protected pick(key: string, value: string): void {
      this.values.update((values) => ({ ...values, [key]: value }));
   }

   protected close(): void {
      this.open.set(null);
   }

   protected submit(): void {
      const open = this.openForm();
      if (!open || this.disabled()) return;
      this.close();
      this.send(open.action.id, userActionMessage(open.form, this.block(), this.values()));
   }

   private send(id: UserActionId, message: string): void {
      this.used.update((used) => new Set(used).add(id));
      this.chosen.emit(message);
   }
}

let nextId = 0;

/** Keeps the server's order, except that lifting a block sits right after the block. */
function liftAfterBlock(a: UserAction, b: UserAction): number {
   if (a.id === 'liftDisqusBlock' && b.id === 'disqusBlock') return 1;
   if (a.id === 'disqusBlock' && b.id === 'liftDisqusBlock') return -1;
   return 0;
}
