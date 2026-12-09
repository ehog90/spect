import {
   ChangeDetectionStrategy,
   Component,
   ElementRef,
   afterRenderEffect,
   input,
   output,
   viewChildren,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import type { ChatSuggestItem, ChatSuggestNote } from '@app/types/chat.type';

/**
 * The composer's pop-up above the field: the slash commands, or the users or forums matching an `@` mention. A listbox for the
 * field's combobox; the field keeps focus (and a phone its keyboard), the page moves the active entry with the arrows.
 */
@Component({
   selector: 'regor-chat-suggest',
   imports: [FaIconComponent, ForumGlyphComponent, ProfilePictureDirective],
   template: `
      <div class="sg-head">
         <span class="sg-glyph" aria-hidden="true">{{ glyph() }}</span
         ><span>{{ heading() }}</span>
         <span class="sg-keys" aria-hidden="true"
            ><kbd>↑</kbd><kbd>↓</kbd><kbd>Enter</kbd><kbd>Esc</kbd></span
         >
      </div>
      @if (items().length > 0) {
         <ul class="sg-list" role="listbox" [id]="listId()" [attr.aria-label]="heading()">
            @for (item of items(); track item.id; let i = $index) {
               <li
                  #option
                  role="option"
                  class="sg-item"
                  [id]="listId() + '-' + i"
                  [class.sg-active]="i === active()"
                  [attr.aria-selected]="i === active()"
                  (mousedown)="$event.preventDefault()"
                  (pointermove)="i !== active() && hovered.emit(i)"
                  (click)="picked.emit(i)"
               >
                  <span class="sg-icon" [class.sg-avatar]="item.avatar">
                     @if (item.avatar) {
                        <img [regorProfilePicture]="item.avatar" pictureTarget="SRC" loading="lazy" alt="" />
                     } @else if (item.forum) {
                        <regor-forum-glyph [forumId]="item.forum" />
                     } @else if (item.icon) {
                        <fa-icon [icon]="['fas', item.icon]" />
                     }
                  </span>
                  <span class="sg-text">
                     <span class="sg-title">
                        @if (item.code) {
                           <code class="sg-code">{{ item.code }}</code>
                        }
                        <span class="sg-name">
                           @for (part of item.title; track $index) {
                              @if (part.match) {
                                 <mark>{{ part.text }}</mark>
                              } @else {
                                 {{ part.text }}
                              }
                           }
                        </span>
                     </span>
                     @if (item.subtitle) {
                        <small class="sg-sub">{{ item.subtitle }}</small>
                     }
                  </span>
                  @if (item.badge) {
                     <span class="sg-badge">{{ item.badge }}</span>
                  }
                  <fa-icon class="sg-enter" [icon]="['fas', 'arrow-turn-down']" aria-hidden="true" />
               </li>
            }
         </ul>
      }
      @if (note(); as n) {
         <p class="sg-note" [class.sg-note-error]="n.kind === 'error'" role="status">
            @switch (n.kind) {
               @case ('loading') {
                  <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
               }
               @case ('error') {
                  <fa-icon [icon]="['fas', 'triangle-exclamation']" />
               }
               @case ('empty') {
                  <fa-icon [icon]="['fas', 'user-slash']" />
               }
               @default {
                  <fa-icon [icon]="['fas', 'keyboard']" />
               }
            }
            <span>{{ n.text }}</span>
         </p>
      }
   `,
   styles: `
      :host {
         position: absolute;
         right: 0;
         bottom: calc(100% + 0.5rem);
         left: 0;
         z-index: 10;
         display: flex;
         flex-direction: column;
         max-height: min(22rem, calc(var(--vv-height, 100dvh) * 0.45));
         overflow: hidden;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.16);
         border-radius: 1.25rem;
         background: color-mix(in srgb, var(--bs-body-bg) 80%, transparent);
         backdrop-filter: blur(22px) saturate(1.6);
         -webkit-backdrop-filter: blur(22px) saturate(1.6);
         box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.06),
            0 1.25rem 2.5rem -1.25rem rgba(0, 0, 0, 0.7);
         color: var(--bs-primary);
         transform-origin: bottom center;
         transition:
            opacity 0.16s ease,
            translate 0.16s ease,
            scale 0.16s ease;

         @starting-style {
            opacity: 0;
            translate: 0 0.4rem;
            scale: 0.98;
         }
      }

      .sg-head {
         display: flex;
         flex: none;
         align-items: center;
         gap: 0.45rem;
         padding: 0.6rem 0.9rem 0.35rem;
         font-size: 0.68rem;
         font-weight: 800;
         letter-spacing: 0.06em;
         text-transform: uppercase;
         opacity: 0.6;
      }

      .sg-glyph {
         display: inline-flex;
         align-items: center;
         justify-content: center;
         width: 1.15rem;
         height: 1.15rem;
         border-radius: 0.3rem;
         background: var(--bs-primary);
         color: var(--bs-body-bg);
         font-family: var(--bs-font-monospace, ui-monospace, monospace);
         font-size: 0.7rem;
         font-weight: 800;
         letter-spacing: 0;
      }

      .sg-keys {
         display: inline-flex;
         gap: 0.2rem;
         margin-left: auto;
         letter-spacing: 0;
         text-transform: none;

         @media (hover: none) {
            display: none;
         }
      }

      kbd {
         padding: 0 0.3rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.3);
         border-radius: 0.3rem;
         background: rgba(var(--bs-primary-rgb), 0.07);
         font: inherit;
         font-size: 0.62rem;
      }

      .sg-list {
         flex: 1 1 auto;
         min-height: 0;
         margin: 0;
         padding: 0.15rem 0.35rem 0.4rem;
         overflow-y: auto;
         overscroll-behavior: contain;
         list-style: none;
         scrollbar-width: thin;
      }

      .sg-item {
         display: flex;
         align-items: center;
         gap: 0.7rem;
         min-height: 3rem;
         padding: 0.4rem 0.6rem;
         border-radius: 0.85rem;
         cursor: pointer;
         -webkit-tap-highlight-color: transparent;
         user-select: none;
         transition: background 0.1s ease;

         &.sg-active {
            background: rgba(var(--bs-primary-rgb), 0.12);
         }

         &:active {
            background: rgba(var(--bs-primary-rgb), 0.18);
         }

         @media (pointer: coarse) {
            min-height: 3.25rem;
         }
      }

      .sg-icon {
         display: inline-flex;
         flex: none;
         align-items: center;
         justify-content: center;
         width: 2.2rem;
         height: 2.2rem;
         overflow: hidden;
         border-radius: 0.7rem;
         background: rgba(var(--bs-primary-rgb), 0.1);
         font-size: 0.85rem;

         &.sg-avatar {
            border-radius: 50%;
         }

         img {
            width: 100%;
            height: 100%;
            object-fit: cover;
         }
      }

      .sg-text {
         display: flex;
         flex: 1 1 auto;
         flex-direction: column;
         min-width: 0;
      }

      .sg-title {
         display: flex;
         align-items: baseline;
         gap: 0.45rem;
         min-width: 0;
         font-size: 0.85rem;
         font-weight: 700;
      }

      .sg-name {
         overflow: hidden;
         text-overflow: ellipsis;
         white-space: nowrap;
      }

      mark {
         padding: 0;
         background: none;
         color: inherit;
         font-weight: 900;
         text-decoration: underline;
         text-decoration-thickness: 2px;
         text-underline-offset: 2px;
      }

      .sg-code {
         flex: none;
         padding: 0.05rem 0.4rem;
         border-radius: 0.4rem;
         background: rgba(var(--bs-primary-rgb), 0.12);
         color: inherit;
         font-size: 0.75rem;
         font-weight: 700;
      }

      .sg-sub {
         overflow: hidden;
         font-size: 0.7rem;
         font-weight: 600;
         text-overflow: ellipsis;
         white-space: nowrap;
         opacity: 0.65;
      }

      .sg-badge {
         flex: none;
         max-width: 7rem;
         overflow: hidden;
         padding: 0.1rem 0.5rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.25);
         border-radius: 999px;
         font-size: 0.65rem;
         font-weight: 800;
         text-overflow: ellipsis;
         white-space: nowrap;
      }

      .sg-enter {
         flex: none;
         font-size: 0.7rem;
         opacity: 0;
         rotate: 90deg;
         transition: opacity 0.1s ease;

         .sg-active & {
            opacity: 0.5;
         }

         @media (hover: none) {
            display: none;
         }
      }

      .sg-note {
         display: flex;
         flex: none;
         align-items: center;
         gap: 0.55rem;
         margin: 0;
         padding: 0.5rem 0.95rem 0.75rem;
         font-size: 0.78rem;
         font-weight: 600;
         opacity: 0.75;
      }

      .sg-note-error {
         color: var(--bs-danger);
         opacity: 1;
      }

      @media (prefers-reduced-motion: reduce) {
         :host,
         .sg-item,
         .sg-enter {
            transition: none;
         }
      }
   `,
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatSuggestComponent {
   public readonly heading = input.required<string>();
   /** The character that opens this menu (`/` or `@`), shown as a key cap before the heading. */
   public readonly glyph = input('/');
   public readonly items = input.required<ChatSuggestItem[]>();
   public readonly active = input(0);
   public readonly note = input<ChatSuggestNote | null>(null);
   /** The listbox's ID, for the field's `aria-controls` and `aria-activedescendant`. */
   public readonly listId = input.required<string>();

   public readonly picked = output<number>();
   public readonly hovered = output<number>();

   private readonly options = viewChildren<ElementRef<HTMLElement>>('option');

   constructor() {
      // The active entry stays in view while the arrows move it through a long list.
      afterRenderEffect(() => {
         this.options()[this.active()]?.nativeElement.scrollIntoView({ block: 'nearest' });
      });
   }
}
