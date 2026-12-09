import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import { actionDefaults, actionOutgoing } from '@app/helpers/chat-action.helper';
import type {
   ChatActionForm,
   ChatActionGroupMeta,
   ChatActionTarget,
   ChatCardAction,
   ChatOutgoing,
} from '@app/types/chat.type';

/** Where actions of a group the card does not know go: "Egyéb", before a `danger` group, else last. */
const OTHER: ChatActionGroupMeta = { key: 'other', title: 'Egyéb', icon: 'ellipsis' };

/**
 * The shared frame of the action cards (`userActions`, `forumActions`): the head the card projects, then the actions
 * grouped, one group a row. An action with parameters (`forms`) opens them under its group first, and the message
 * carries the picked values; any other is sent with the server's message and command, as is. Every action used is
 * ticked: the messages name the user or forum by ID, so the card stays usable after a pick.
 */
@Component({
   selector: 'regor-chat-action-card',
   imports: [FaIconComponent],
   host: { '[style.--ac-accent]': 'accent()' },
   template: `
      <!-- Hungarian, so long labels break at the language's syllables (the document says \`en\`). -->
      <article class="ac" lang="hu" [attr.aria-label]="target().name">
         <header class="ac-head"><ng-content /></header>

         <div class="ac-groups">
            @for (group of grouped(); track group.key) {
               <section class="ac-group" [class.ac-danger]="group.tone === 'danger'">
                  <h4 class="ac-group-title"><fa-icon [icon]="['fas', group.icon]" />{{ group.title }}</h4>
                  <div class="ac-grid">
                     @for (action of group.actions; track action.id) {
                        @let done = used().has(action.id);
                        @let form = formOf(action);
                        <button
                           type="button"
                           class="ac-btn"
                           [class.ac-used]="done"
                           [class.ac-open]="open() === action.id"
                           [class.ac-success]="tones()[action.id] === 'success'"
                           [attr.data-action]="action.id"
                           [attr.aria-expanded]="form ? open() === action.id : null"
                           [attr.aria-controls]="form ? formId : null"
                           [disabled]="disabled()"
                           (click)="choose(action)"
                        >
                           <span class="ac-btn-icon">
                              @if (done) {
                                 <fa-icon [icon]="['fas', 'check']" />
                              } @else if (icon(action) === 'regorfrog') {
                                 <span class="ac-frog" aria-hidden="true"></span>
                              } @else {
                                 <fa-icon [icon]="['fas', icon(action)]" />
                              }
                           </span>
                           <span class="ac-btn-label">{{ form?.label ?? action.label }}</span>
                           @if (form) {
                              <fa-icon class="ac-btn-more" [icon]="['fas', 'sliders']" />
                           } @else if (action.command) {
                              <fa-icon class="ac-btn-more" [icon]="['fas', 'bolt']" title="Azonnal, AI nélkül" />
                           }
                        </button>
                     }
                  </div>
                  @if (openForm(); as o) {
                     @if (o.group === group.key) {
                        <div class="ac-form" role="group" [id]="formId" [attr.aria-label]="o.label">
                           <div class="ac-form-head">
                              <span class="ac-form-title">
                                 <fa-icon [icon]="['fas', o.icon === 'regorfrog' ? 'frog' : o.icon]" />{{ o.label }}
                              </span>
                              <button type="button" class="ac-close" aria-label="Bezárás" (click)="close()">
                                 <fa-icon [icon]="['fas', 'xmark']" />
                              </button>
                           </div>
                           @for (param of o.form.params; track param.key) {
                              <div class="ac-param">
                                 <span class="ac-param-label" [id]="formId + '-' + param.key">{{ param.label }}</span>
                                 <div class="ac-chips" role="group" [attr.aria-labelledby]="formId + '-' + param.key">
                                    @for (option of param.options; track option.value) {
                                       @let on = values()[param.key] === option.value;
                                       <button
                                          type="button"
                                          class="ac-chip"
                                          [class.ac-chip-on]="on"
                                          [attr.aria-pressed]="on"
                                          (click)="pick(param.key, option.value)"
                                       >
                                          {{ option.label }}
                                       </button>
                                    }
                                 </div>
                              </div>
                           }
                           <div class="ac-form-foot">
                              <button type="button" class="ac-send" [disabled]="disabled()" (click)="submit()">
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

      .ac {
         display: flex;
         flex-direction: column;
         gap: 0.9rem;
         padding: 0.9rem;
         border: 1px solid var(--hairline);
         border-radius: 1.25rem;
         background:
            radial-gradient(
               120% 80% at 0% 0%,
               color-mix(in srgb, var(--ac-accent, var(--bs-primary)) 12%, transparent),
               transparent 60%
            ),
            var(--tint);
         animation: ac-in 0.25s ease both;
      }

      @keyframes ac-in {
         from {
            opacity: 0;
            translate: 0 0.4rem;
         }
      }

      .ac-head {
         display: flex;
         align-items: center;
         gap: 0.8rem;
         min-width: 0;
      }

      // One group a row: the heading, then its buttons flowing on as many lines as they need.
      .ac-groups {
         display: flex;
         flex-direction: column;
         gap: 0.85rem;
         padding-top: 0.85rem;
         border-top: 1px solid var(--hairline);
      }

      .ac-group {
         display: flex;
         flex-direction: column;
         gap: 0.5rem;
         min-width: 0;
      }

      .ac-group-title {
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

      .ac-grid {
         display: flex;
         flex-wrap: wrap;
         gap: 0.45rem;
      }

      .ac-btn {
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

      .ac-btn-icon {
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

      .ac-btn-label {
         min-width: 0;
         white-space: nowrap;
      }

      .ac-used .ac-btn-icon {
         background: var(--bs-primary);
         color: var(--bs-body-bg);
      }

      .ac-btn-more {
         margin-left: auto;
         padding-left: 0.15rem;
         font-size: 0.7rem;
         opacity: 0.55;
      }

      .ac-open {
         border-color: currentColor;
         background: var(--tint-strong);
      }

      // The parameters of the open action, under its group's buttons (beside the heading column when wide).
      .ac-form {
         display: flex;
         flex-direction: column;
         gap: 0.75rem;
         width: 100%;
         max-width: 34rem;
         padding: 0.75rem 0.85rem 0.85rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.3);
         border-radius: 1rem;
         background: color-mix(in srgb, var(--bs-body-bg) 80%, transparent);
         animation: ac-in 0.2s ease both;
      }

      .ac-form-head {
         display: flex;
         align-items: center;
         justify-content: space-between;
         gap: 0.5rem;
      }

      .ac-form-title {
         display: flex;
         align-items: center;
         gap: 0.45rem;
         min-width: 0;
         color: var(--bs-primary);
         font-size: 0.82rem;
         font-weight: 800;
      }

      .ac-close {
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
      .ac-param {
         display: grid;
         grid-template-columns: 5.5rem minmax(0, 1fr);
         align-items: center;
         gap: 0.6rem;
         min-width: 0;
      }

      .ac-param-label {
         font-size: 0.66rem;
         font-weight: 800;
         letter-spacing: 0.06em;
         text-transform: uppercase;
         opacity: 0.6;
      }

      // One track, every option the same width.
      .ac-chips {
         display: grid;
         grid-auto-columns: minmax(0, 1fr);
         grid-auto-flow: column;
         gap: 2px;
         padding: 3px;
         border: 1px solid var(--hairline);
         border-radius: 0.8rem;
         background: var(--tint);
      }

      .ac-chip {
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

      .ac-chip-on,
      .ac-chip-on:hover {
         background: var(--bs-primary);
         color: var(--bs-body-bg);
         box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
      }

      .ac-form-foot {
         display: flex;
         justify-content: flex-end;
      }

      .ac-send {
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

      .ac-frog {
         display: inline-block;
         width: 1.1em;
         height: 1.1em;
         background: currentColor;
         mask: url('/assets/regorfrog.svg') center / contain no-repeat;
      }

      .ac-danger {
         .ac-btn {
            border-color: color-mix(in srgb, var(--bs-danger) 35%, transparent);
            color: var(--bs-danger);

            &:hover:not(:disabled) {
               background: color-mix(in srgb, var(--bs-danger) 12%, transparent);
            }
         }

         .ac-btn-icon {
            background: color-mix(in srgb, var(--bs-danger) 14%, transparent);
         }

         .ac-used .ac-btn-icon {
            background: var(--bs-danger);
            color: var(--bs-body-bg);
         }

         .ac-success {
            border-color: color-mix(in srgb, var(--bs-success) 40%, transparent);
            color: var(--bs-success);

            .ac-btn-icon {
               background: color-mix(in srgb, var(--bs-success) 14%, transparent);
            }
         }
      }

      // Wide: the heading in a column of its own on the left, the buttons beside it.
      @container (min-width: 40rem) {
         .ac-group {
            display: grid;
            grid-template-columns: 8.5rem minmax(0, 1fr);
            align-items: start;
            gap: 1rem;
         }

         .ac-group-title {
            min-height: 2.75rem;
         }

         .ac-form {
            grid-column: 2;
         }
      }

      // Narrow: the label above its picker; the options wrap in even columns.
      @container (max-width: 34rem) {
         .ac-form {
            max-width: none;
         }

         .ac-param {
            grid-template-columns: minmax(0, 1fr);
            gap: 0.35rem;
         }

         .ac-chips {
            grid-auto-flow: row;
            grid-template-columns: repeat(auto-fit, minmax(3.4rem, 1fr));
         }
      }

      // Phones: a compact card, two buttons a row of the same width. Long labels wrap at word boundaries (hyphenated
      // at syllables when a word alone does not fit), balanced over their lines, never cut mid-letter.
      @container (max-width: 30rem) {
         .ac {
            gap: 0.65rem;
            padding: 0.65rem;
            border-radius: 1rem;
         }

         .ac-head {
            gap: 0.65rem;
         }

         .ac-groups {
            gap: 0.7rem;
            padding-top: 0.65rem;
         }

         .ac-group {
            gap: 0.35rem;
         }

         .ac-group-title {
            font-size: 0.62rem;
         }

         .ac-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 0.35rem;
         }

         .ac-btn {
            gap: 0.45rem;
            min-height: 2.6rem;
            padding: 0.3rem 0.45rem 0.3rem 0.3rem;
            border-radius: 0.7rem;
            font-size: 0.74rem;
            line-height: 1.15;
         }

         .ac-btn-icon {
            width: 1.6rem;
            height: 1.6rem;
            border-radius: 0.5rem;
            font-size: 0.7rem;
         }

         .ac-btn-label {
            white-space: normal;
            overflow-wrap: break-word;
            -webkit-hyphens: auto;
            hyphens: auto;
            text-wrap: balance;
         }

         .ac-btn-more {
            align-self: flex-start;
            padding: 0.15rem 0 0 0.1rem;
            font-size: 0.58rem;
         }

         .ac-form {
            gap: 0.6rem;
            padding: 0.6rem 0.65rem 0.7rem;
            border-radius: 0.85rem;
         }

         .ac-chip {
            min-height: 1.95rem;
            font-size: 0.72rem;
         }

         .ac-send {
            width: 100%;
            min-height: 2.3rem;
         }
      }

      @media (prefers-reduced-motion: reduce) {
         .ac,
         .ac-form {
            animation: none;
         }

         .ac-btn {
            transition: none;
         }
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatActionCardComponent {
   /** The actions, in display order. */
   public readonly actions = input.required<readonly ChatCardAction[]>();
   /** The groups, in display order; actions of an unknown group land in "Egyéb". */
   public readonly groups = input.required<readonly ChatActionGroupMeta[]>();
   /** The parameters of the actions that take any, by action ID. */
   public readonly forms = input<Partial<Record<string, ChatActionForm>>>({});
   /** `regorfrog` is the frog drawing (a CSS mask), not a Font Awesome icon. */
   public readonly icons = input<Partial<Record<string, IconName | 'regorfrog'>>>({});
   /** Actions that stand out within their group (lifting a block). */
   public readonly tones = input<Partial<Record<string, 'success'>>>({});
   /** What the card is about, as the action messages name it. */
   public readonly target = input.required<ChatActionTarget>();
   /** The tint of the card's glow: the forum's colour; the theme's when not set. */
   public readonly accent = input<string | null>(null);
   /** Set by the page while an answer is on its way. */
   public readonly disabled = input(false);
   /** The next turn of the same conversation: the message, with the command when the action has one. */
   public readonly chosen = output<ChatOutgoing>();

   /** The actions already sent from this card; reset when the actions change (another block). */
   protected readonly used = linkedSignal<readonly ChatCardAction[], ReadonlySet<string>>({
      source: this.actions,
      computation: () => new Set(),
   });

   /** The action whose parameters are open; one at a time, closed when the actions change. */
   protected readonly open = linkedSignal<readonly ChatCardAction[], string | null>({
      source: this.actions,
      computation: () => null,
   });
   /** The picked values of the open action, by parameter key. */
   protected readonly values = signal<Record<string, string>>({});

   protected readonly formId = `ac-form-${nextId++}`;

   /** The groups with their actions, empty ones left out; "Egyéb" before a `danger` group, else last. */
   protected readonly grouped = computed(() => {
      const groups = [...this.groups()];
      const danger = groups.findIndex((g) => g.tone === 'danger');
      groups.splice(danger < 0 ? groups.length : danger, 0, OTHER);
      const known = new Set(this.groups().map((g) => g.key));
      return groups
         .map((g) => ({
            ...g,
            actions: this.actions().filter((a) => (known.has(a.group) ? a.group === g.key : g.key === OTHER.key)),
         }))
         .filter((g) => g.actions.length > 0);
   });

   protected readonly openForm = computed(() => {
      const id = this.open();
      const action = id ? this.actions().find((a) => a.id === id) : undefined;
      const form = action ? this.formOf(action) : null;
      if (!action || !form) return null;
      const group = this.groups().some((g) => g.key === action.group) ? action.group : OTHER.key;
      return { action, form, group, label: form.label ?? action.label, icon: this.icon(action) };
   });

   protected icon(action: ChatCardAction): IconName | 'regorfrog' {
      return this.icons()[action.id] ?? 'bolt';
   }

   protected formOf(action: ChatCardAction): ChatActionForm | null {
      return this.forms()[action.id] ?? null;
   }

   /** An action with parameters opens (or closes) them; any other is sent at once. */
   protected choose(action: ChatCardAction): void {
      if (this.disabled()) return;
      const form = this.formOf(action);
      if (form) {
         if (this.open() === action.id) {
            this.close();
         } else {
            this.values.set(actionDefaults(form));
            this.open.set(action.id);
         }
         return;
      }
      this.send(action.id, { message: action.message, command: action.command ?? null });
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
      this.send(open.action.id, actionOutgoing(open.form, open.action, this.target(), this.values()));
   }

   private send(id: string, outgoing: ChatOutgoing): void {
      this.used.update((used) => new Set(used).add(id));
      this.chosen.emit(outgoing);
   }
}

let nextId = 0;
