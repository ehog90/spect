import {
   ChangeDetectionStrategy,
   Component,
   ElementRef,
   computed,
   inject,
   signal,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { filter, fromEvent, map } from 'rxjs';

/** Below this width the trigger is an icon button and the panel spans the screen. */
const WIDE_QUERY = '(min-width: 768px)';
const PANEL_WIDTH_REM = 36;
const PANEL_MARGIN_PX = 8;

type AiSuggestion = {
   readonly label: string;
   readonly hint: string;
   readonly icon: IconProp;
   /** What lands in the chat's field. */
   readonly prompt: string;
   /** The prompt still needs something typed after it (e.g. a user name), so it fills the field here first. */
   readonly needsInput?: boolean;
   /** Belongs to the page on screen. */
   readonly contextual?: boolean;
};

const GENERIC_SUGGESTIONS: readonly AiSuggestion[] = [
   {
      label: 'Mi történik most a fórumokon?',
      hint: 'Friss összefoglaló az aktivitásról',
      icon: ['fas', 'bolt'],
      prompt: 'Mi történik most a fórumokon? Foglald össze a legfrissebb aktivitást.',
   },
   {
      label: 'Legaktívabb szálak',
      hint: '/last_active_threads',
      icon: ['fas', 'fire'],
      prompt: '/last_active_threads',
   },
   {
      label: 'Legaktívabb felhasználók',
      hint: '/last_active_users',
      icon: ['fas', 'users'],
      prompt: '/last_active_users',
   },
   {
      label: 'Felhasználó átvilágítása',
      hint: '/user @név',
      icon: ['fas', 'id-card'],
      prompt: '/user @',
      needsInput: true,
   },
];

/** Suggestions for the page on screen, read from its URL. */
function contextSuggestions(url: string): AiSuggestion[] {
   const path = url.split(/[?#]/)[0];
   const params = new URLSearchParams(url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '');

   const cadre = /^\/cadre-sheet\/([^/]+)/.exec(path);
   if (cadre) {
      const userId = decodeURIComponent(cadre[1]);
      return [
         {
            label: 'Mit tudsz erről a felhasználóról?',
            hint: 'A megnyitott káderlap alapján',
            icon: ['fas', 'user-secret'],
            prompt: `Mit tudsz a(z) ${userId} Disqus azonosítójú felhasználóról? Mutasd be az aktivitását és a stílusát.`,
            contextual: true,
         },
      ];
   }

   const threadId = path === '/thread-view' ? params.get('threadId') : null;
   if (threadId) {
      return [
         {
            label: 'Foglald össze ezt a szálat',
            hint: 'A megnyitott szál vitája röviden',
            icon: ['fas', 'list-ul'],
            prompt: `Foglald össze a(z) ${threadId} azonosítójú szál vitáját: miről szól, kik a fő hozzászólók, mi a hangulat?`,
            contextual: true,
         },
      ];
   }

   const forum = /^\/forum-stat\/([^/]+)/.exec(path);
   if (forum) {
      const slug = decodeURIComponent(forum[1]);
      return [
         {
            label: 'Hogy áll ma ez a fórum?',
            hint: slug,
            icon: ['fas', 'chart-line'],
            prompt: `Hogyan alakul ma a(z) ${slug} fórum aktivitása? Melyek a legaktívabb szálak és kommentelők?`,
            contextual: true,
         },
      ];
   }

   return [];
}

/**
 * The header's entry to Hector (Hector a SPECTor, the AI assistant): a "Kérdezz…" bar (an icon button on phones) that opens a panel with a question field
 * and suggestions, some of them for the page on screen. ⌘K / Ctrl+K opens it from anywhere in the shell. The question
 * is handed to Hector through `/chat?q=…`, where it waits in the field to be sent.
 */
@Component({
   selector: 'regor-header-ai',
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [FaIconComponent],
   host: { '(document:keydown)': 'onDocumentKeydown($event)' },
   template: `
      <button
         #trigger
         type="button"
         class="ai-trigger"
         [class.is-open]="open()"
         aria-haspopup="dialog"
         [attr.aria-expanded]="open()"
         aria-controls="header-ai-panel"
         [attr.aria-label]="'Kérdezz Hectortól (' + shortcut + ')'"
         (click)="$event.stopPropagation(); toggle()"
      >
         <span class="ai-frog" aria-hidden="true"></span>
         <span class="ai-trigger-text">Kérdezz Hectortól…</span>
         <kbd class="ai-kbd" aria-hidden="true">{{ shortcut }}</kbd>
      </button>

      @if (open()) {
         <div class="ai-backdrop" (click)="close()" aria-hidden="true"></div>
         <div
            class="ai-panel"
            id="header-ai-panel"
            role="dialog"
            aria-label="Hector a SPECTor"
            [style.top.px]="pos().top"
            [style.left.px]="pos().left"
            [style.width.px]="pos().width"
            (keydown.escape)="close(true)"
         >
            <form class="ai-field" (submit)="$event.preventDefault(); ask(draft())">
               <fa-icon class="ai-field-icon" [icon]="['fas', 'wand-magic-sparkles']" />
               <input
                  #field
                  class="ai-input"
                  type="text"
                  [value]="draft()"
                  (input)="draft.set($any($event.target).value)"
                  placeholder="Kérdezz bármit a fórumokról…"
                  aria-label="Kérdés Hectornak"
                  enterkeyhint="send"
                  autocomplete="off"
                  spellcheck="false"
               />
               <button type="submit" class="ai-send" [disabled]="!draft().trim()" aria-label="Tovább Hectorhoz">
                  <fa-icon [icon]="['fas', 'arrow-up']" />
               </button>
            </form>

            <ul class="ai-suggestions" aria-label="Javaslatok">
               @for (s of suggestions(); track s.label) {
                  <li>
                     <button type="button" class="ai-suggestion" [class.contextual]="s.contextual" (click)="pick(s)">
                        <span class="ai-suggestion-icon"><fa-icon [icon]="s.icon" /></span>
                        <span class="ai-suggestion-text">
                           <span class="ai-suggestion-label">{{ s.label }}</span>
                           <span class="ai-suggestion-hint">{{ s.hint }}</span>
                        </span>
                        @if (s.contextual) {
                           <span class="ai-suggestion-tag">Ezen az oldalon</span>
                        } @else {
                           <fa-icon class="ai-suggestion-go" [icon]="['fas', 'arrow-right']" />
                        }
                     </button>
                  </li>
               }
            </ul>

            <footer class="ai-foot">
               <button type="button" class="ai-open-chat" (click)="ask('')">
                  <fa-icon [icon]="['fas', 'comments']" /> Beszélgetések megnyitása
               </button>
               <span class="ai-foot-keys" aria-hidden="true"><kbd>↵</kbd> küldés <kbd>Esc</kbd> bezárás</span>
            </footer>
         </div>
      }
   `,
   styleUrl: './header-ai.component.scss',
})
export class HeaderAiComponent {
   private readonly router = inject(Router);

   private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
   private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

   public readonly open = signal(false);
   public readonly draft = signal('');
   public readonly pos = signal({ top: 0, left: 0, width: 0 });

   public readonly shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K';

   private readonly url = toSignal(
      this.router.events.pipe(
         filter((event) => event instanceof NavigationEnd),
         map(() => this.router.url),
      ),
      { initialValue: this.router.url },
   );

   public readonly suggestions = computed(() => [...contextSuggestions(this.url()), ...GENERIC_SUGGESTIONS]);

   constructor() {
      // Leaving the page closes the panel; its suggestions belonged to that page.
      this.router.events
         .pipe(
            filter((event) => event instanceof NavigationEnd),
            takeUntilDestroyed(),
         )
         .subscribe(() => this.open.set(false));

      fromEvent(window.visualViewport ?? window, 'resize')
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.open() && this.place());
   }

   public toggle(): void {
      // On phones the icon is a plain way into Hector: a fresh conversation, no panel.
      if (!matchMedia(WIDE_QUERY).matches) {
         this.ask('');
         return;
      }
      if (this.open()) {
         this.close();
      } else {
         this.show();
      }
   }

   public show(): void {
      this.place();
      this.open.set(true);
      // The field exists once the panel has rendered.
      setTimeout(() => this.field()?.nativeElement.focus());
   }

   public close(restoreFocus = false): void {
      this.open.set(false);
      if (restoreFocus) this.trigger().nativeElement.focus();
   }

   public pick(suggestion: AiSuggestion): void {
      if (suggestion.needsInput) {
         this.draft.set(suggestion.prompt);
         const input = this.field()?.nativeElement;
         if (input) {
            input.value = suggestion.prompt;
            input.focus();
            input.setSelectionRange(suggestion.prompt.length, suggestion.prompt.length);
         }
         return;
      }
      this.ask(suggestion.prompt);
   }

   /** Over to Hector in a new conversation; an empty question just opens a blank one. */
   public ask(question: string): void {
      const q = question.trim();
      this.open.set(false);
      this.draft.set('');
      void this.router.navigate(['/chat'], { queryParams: q ? { new: 1, q } : { new: 1 } });
   }

   /** Under the trigger on wide screens, across the screen under the header on phones. */
   public place(): void {
      const rect = this.trigger().nativeElement.getBoundingClientRect();
      const header = this.trigger().nativeElement.closest('header')?.getBoundingClientRect();
      const viewport = window.innerWidth;
      const top = Math.round((header?.bottom ?? rect.bottom) + PANEL_MARGIN_PX);

      if (!matchMedia(WIDE_QUERY).matches) {
         this.pos.set({ top, left: PANEL_MARGIN_PX, width: viewport - 2 * PANEL_MARGIN_PX });
         return;
      }
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const width = Math.min(PANEL_WIDTH_REM * rem, viewport - 2 * PANEL_MARGIN_PX);
      const left = Math.min(Math.max(PANEL_MARGIN_PX, rect.left), viewport - width - PANEL_MARGIN_PX);
      this.pos.set({ top, left, width });
   }

   public onDocumentKeydown(event: KeyboardEvent): void {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
         event.preventDefault();
         this.toggle();
      }
   }
}
