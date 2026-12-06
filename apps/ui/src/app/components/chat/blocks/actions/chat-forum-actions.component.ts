import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import { FORUM_ACTION_FORMS, forumActionTarget, mergeActions } from '@app/helpers/chat-action.helper';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';
import type {
   ChatActionGroupMeta,
   ChatOutgoing,
   ForumAction,
   ForumActionId,
   ForumActionsBlock,
} from '@app/types/chat.type';
import { ChatActionCardComponent } from './chat-action-card.component';

const GROUPS: ChatActionGroupMeta[] = [
   { key: 'activity', title: 'Aktivitás', icon: 'chart-line' },
   { key: 'comments', title: 'Kommentek', icon: 'comments' },
   { key: 'threads', title: 'Szálak', icon: 'newspaper' },
];

/** `regorfrog` is the frog drawing (a CSS mask), not a Font Awesome icon. */
const ICONS: Record<ForumActionId, IconName | 'regorfrog'> = {
   activityGraph1: 'diagram-project',
   activityGraph7: 'diagram-project',
   lastActiveUsers: 'users',
   lastComments: 'comment-dots',
   lastRegorings: 'regorfrog',
   triangulation: 'draw-polygon',
   newestThreads: 'newspaper',
};

/**
 * The `forumActions` block, the answer to `/forum`: the picked forum (its icon in its own colours, its ID, whether
 * its ingestion is paused) on the shared action card, with the actions and their parameters (`FORUM_ACTION_FORMS`).
 * `lastActiveUsers` carries a command: it runs `/last_active_users` without Claude.
 */
@Component({
   selector: 'regor-chat-forum-actions',
   imports: [FaIconComponent, SafeHtmlPipe, ChatActionCardComponent],
   template: `
      @let visual = block().forum?.visualData;
      <regor-chat-action-card
         [actions]="actions()"
         [groups]="groups"
         [forms]="forms"
         [icons]="icons"
         [target]="target()"
         [accent]="visual?.backgroundColor ?? null"
         [disabled]="disabled()"
         (chosen)="chosen.emit($event)"
      >
         <span
            class="fc-glyph"
            [class.fc-glyph-paused]="block().deactivated"
            [style.background]="visual?.backgroundColor"
            [style.color]="visual?.foregroundColor"
         >
            @if (visual?.icon; as icon) {
               <svg [innerHTML]="icon | safeHtml"></svg>
            } @else {
               <span class="fc-abbr">{{ block().name.slice(0, 2) }}</span>
            }
         </span>
         <div class="fc-who">
            <strong class="fc-name">{{ block().name }}</strong>
            <div class="fc-meta">
               <span><fa-icon [icon]="['fas', 'landmark']" />{{ block().forumId }}</span>
               @if (block().deactivated) {
                  <span class="fc-paused"><fa-icon [icon]="['fas', 'pause']" />szünetel</span>
               } @else if (!block().forum) {
                  <span>ismeretlen fórum</span>
               }
            </div>
         </div>
      </regor-chat-action-card>
   `,
   styles: `
      :host {
         display: block;
      }

      // The forum's icon in its own colours, as on its pages.
      .fc-glyph {
         display: inline-flex;
         flex: none;
         align-items: center;
         justify-content: center;
         width: 3.2rem;
         height: 3.2rem;
         overflow: hidden;
         border-radius: 0.95rem;
         background: rgba(var(--bs-primary-rgb), 0.14);
         color: var(--bs-primary);
         box-shadow:
            0 0 0 2px var(--bs-body-bg),
            0 0 0 3.5px rgba(var(--bs-primary-rgb), 0.25),
            0 0.5rem 1.2rem -0.6rem rgba(0, 0, 0, 0.5);

         svg {
            width: 1.7rem;
            height: 1.7rem;
            fill: currentColor;
         }
      }

      .fc-glyph-paused {
         filter: grayscale(0.85);
         opacity: 0.7;
      }

      .fc-abbr {
         font-size: 1.05rem;
         font-weight: 800;
         text-transform: uppercase;
      }

      .fc-who {
         display: flex;
         flex-direction: column;
         gap: 0.2rem;
         min-width: 0;
      }

      .fc-name {
         overflow: hidden;
         font-size: 1rem;
         font-weight: 800;
         letter-spacing: -0.01em;
         text-overflow: ellipsis;
         white-space: nowrap;
      }

      .fc-meta {
         display: flex;
         flex-wrap: wrap;
         align-items: center;
         gap: 0.25rem 0.7rem;
         font-size: 0.72rem;
         font-weight: 600;

         > span {
            display: inline-flex;
            align-items: center;
            gap: 0.3rem;
            opacity: 0.8;
         }
      }

      // Phones (the card's width): a smaller icon, and a long name on up to two lines instead of cut off.
      @container (max-width: 30rem) {
         .fc-glyph {
            width: 2.6rem;
            height: 2.6rem;
            border-radius: 0.8rem;

            svg {
               width: 1.4rem;
               height: 1.4rem;
            }
         }

         .fc-abbr {
            font-size: 0.9rem;
         }

         .fc-name {
            display: -webkit-box;
            font-size: 0.92rem;
            line-height: 1.2;
            white-space: normal;
            overflow-wrap: anywhere;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 2;
            line-clamp: 2;
         }

         .fc-meta {
            gap: 0.15rem 0.55rem;
            font-size: 0.68rem;
         }
      }

      .fc-meta > .fc-paused {
         padding: 0.05rem 0.5rem;
         border: 1px solid color-mix(in srgb, var(--bs-warning) 55%, transparent);
         border-radius: 999px;
         background: color-mix(in srgb, var(--bs-warning) 14%, transparent);
         color: var(--bs-warning);
         font-weight: 800;
         opacity: 1;
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatForumActionsComponent {
   public readonly block = input.required<ForumActionsBlock>();
   /** Set by the page while an answer is on its way. */
   public readonly disabled = input(false);
   /** The next turn of the same conversation: the message, with the command when the action has one. */
   public readonly chosen = output<ChatOutgoing>();

   protected readonly groups = GROUPS;
   protected readonly forms = FORUM_ACTION_FORMS;
   protected readonly icons = ICONS;

   protected readonly target = computed(() => forumActionTarget(this.block()));
   /** With a days picker the two activity graph buttons are the same action: the 7-day one stays. */
   protected readonly actions = computed(() =>
      withTriangulation(mergeActions(this.block().actions, [['activityGraph7', 'activityGraph1']])),
   );
}

/** The triangulation is offered on every forum, with the comments, also when the server does not list it. */
function withTriangulation(actions: ForumAction[]): ForumAction[] {
   if (actions.some((a) => a.id === 'triangulation')) return actions;
   const triangulation: ForumAction = {
      id: 'triangulation',
      group: 'comments',
      label: 'Háromszögelés',
      message: 'Dolgozd fel a fórum kommentjeit, és a bennük említett helyeket háromszögeld be a térképen.',
      command: null,
   };
   // Right after the last of the comment actions; the groups are drawn in their own order either way.
   const at = actions.map((a) => a.group).lastIndexOf('comments');
   return at === -1 ? [...actions, triangulation] : [...actions.slice(0, at + 1), triangulation, ...actions.slice(at + 1)];
}
