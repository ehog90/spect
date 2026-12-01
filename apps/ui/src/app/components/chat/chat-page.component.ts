import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   Injector,
   afterNextRender,
   computed,
   effect,
   inject,
   signal,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type {
   ChatAssistantMessage,
   ChatConversationSummary,
   ChatEvent,
   ChatMessage,
   ChatToolStep,
   ChatUserMessage,
} from '@app/types/chat.type';
import {
   CHAT_WAITING_QUIPS,
   conversationMessages,
   emptyAnswer,
   forgetCollapsed,
   loadChat,
   nextQuip,
   responseFields,
   saveChat,
   saveCollapsed,
   withCollapsed,
} from '@helpers/chat.helper';
import { applyToolEvent, toolSteps } from '@helpers/chat-tool.helper';
import { AppScrollService } from '@services/app-scroll.service';
import { ChatDataService } from '@services/data/chat-data.service';
import { VisualViewportService } from '@services/visual-viewport.service';
import { Subscription, fromEvent } from 'rxjs';
import { ChatBackfillChoiceComponent } from './chat-backfill-choice.component';
import { ChatDisqusBlockChoiceComponent } from './chat-disqus-block-choice.component';
import { ChatEntitiesComponent } from './chat-entities.component';
import { ChatHistoryComponent } from './chat-history.component';
import { ChatMarkdownPipe } from './chat-markdown.pipe';

/** Distance from the bottom (px) within which new text keeps the view pinned to the end. */
const FOLLOW_THRESHOLD = 160;
const MAX_INPUT_ROWS = 8;
/** With the on-screen keyboard up a phone shows little of the chat; the field leaves room for the answer. */
const MAX_INPUT_ROWS_KEYBOARD = 4;
/** A drag over the conversation longer than this (px) puts the on-screen keyboard away, as in chat apps. */
const DISMISS_DRAG = 12;
const QUIP_INTERVAL_MS = 3500;
const NARROW_QUERY = '(max-width: 575.98px)';

const timeFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });

type StopNotice = { icon: 'scissors' | 'hand' | 'filter'; text: string };

@Component({
   selector: 'regor-chat-page',
   templateUrl: './chat-page.component.html',
   styleUrls: ['./chat-page.component.scss'],
   imports: [
      FaIconComponent,
      ChatBackfillChoiceComponent,
      ChatDisqusBlockChoiceComponent,
      ChatEntitiesComponent,
      ChatHistoryComponent,
      ChatMarkdownPipe,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPageComponent {
   private readonly chat = inject(ChatDataService);
   private readonly injector = inject(Injector);
   private readonly destroyRef = inject(DestroyRef);
   private readonly appScroll = inject(AppScrollService);
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

   /** The on-screen keyboard is up: the layout gets compact and the field shorter. */
   public readonly keyboardOpen = inject(VisualViewportService).keyboardOpen;

   private readonly input = viewChild<ElementRef<HTMLTextAreaElement>>('input');
   private readonly history = viewChild.required(ChatHistoryComponent);

   public readonly messages = signal<ChatMessage[]>([]);
   public readonly draft = signal('');
   public readonly conversationId = signal<string | null>(null);
   /** The conversation's title, from the server; null until the first answer is done. */
   public readonly summary = signal<string | null>(null);
   /** A stored conversation is being fetched to replace the one on screen. */
   public readonly opening = signal<string | null>(null);
   /** Why a stored conversation could not be opened. */
   public readonly openError = signal<string | null>(null);
   /** False when the reader scrolled up; new text then no longer drags the view down. */
   public readonly following = signal(true);
   public readonly copiedId = signal<string | null>(null);

   public readonly busy = computed(() => {
      const last = this.messages().at(-1);
      return last?.role === 'assistant' && last.state === 'streaming';
   });
   public readonly canSend = computed(() => this.draft().trim().length > 0 && !this.busy());
   public readonly empty = computed(() => this.messages().length === 0);
   /** A new pick each time the welcome screen opens (page load or "Új beszélgetés"). */
   /** Phones get a short placeholder: the long one wraps to two lines in the one-line field. */
   private readonly narrow = signal(matchMedia(NARROW_QUERY).matches);
   public readonly placeholder = computed(() =>
      this.narrow() ? 'Kérdezz bármit…' : 'Kérdezz bármit a kommentekről, felhasználókról…',
   );
   /** The questions asked so far, oldest first, for ↑ / ↓ in the field. */
   private readonly questions = computed(() =>
      this.messages()
         .filter((m): m is ChatUserMessage => m.role === 'user')
         .map((m) => m.text),
   );
   /** Which earlier question the field shows; null when it holds the user's own text. */
   private recalled: number | null = null;
   /** An answer is on its way but no text has arrived yet. */
   public readonly waiting = computed(() => {
      const last = this.messages().at(-1);
      return last?.role === 'assistant' && last.state === 'streaming' && !last.text;
   });
   private readonly quipIndex = signal<number | null>(null);
   public readonly quip = computed(() => {
      const index = this.quipIndex();
      return index === null ? null : CHAT_WAITING_QUIPS[index];
   });

   private turn: Subscription | null = null;
   private openSub: Subscription | null = null;
   private quipTimer: ReturnType<typeof setInterval> | null = null;
   /** Text deltas wait here and are applied once per frame: re-rendering Markdown per token would stutter. */
   private pendingText = '';
   private frame: number | null = null;

   constructor() {
      const stored = loadChat();
      if (stored) {
         this.messages.set(withCollapsed(stored.conversationId, stored.messages));
         this.conversationId.set(stored.conversationId);
         this.summary.set(stored.summary ?? null);
      }

      effect(() => saveChat(this.conversationId(), this.summary(), this.messages()));

      // `#content` (the page's scroll container) exists before routed pages are created.
      this.appScroll
         .scroll$()
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.following.set(this.nearBottom()));

      // A new quip right away, then another every few seconds until the first words arrive.
      effect(() => {
         if (this.waiting()) {
            if (this.quipTimer !== null) return;
            this.quipIndex.set(nextQuip(null));
            this.quipTimer = setInterval(() => this.quipIndex.update((i) => nextQuip(i)), QUIP_INTERVAL_MS);
         } else {
            this.stopQuips();
         }
      });

      this.destroyRef.onDestroy(() => {
         this.stopQuips();
         this.turn?.unsubscribe();
         this.openSub?.unsubscribe();
         if (this.frame !== null) cancelAnimationFrame(this.frame);
      });

      const narrowQuery = matchMedia(NARROW_QUERY);
      fromEvent<MediaQueryListEvent>(narrowQuery, 'change')
         .pipe(takeUntilDestroyed())
         .subscribe((event) => this.narrow.set(event.matches));

      // The keyboard changes how tall the field may grow.
      effect(() => {
         this.keyboardOpen();
         this.afterRender(() => this.resizeInput());
      });

      afterNextRender(() => {
         this.resizeInput();
         this.scrollToEnd('instant');
         this.keepEndInViewOnResize();
         this.dismissKeyboardOnDrag();
      });
   }

   // #region Actions

   public send(text = this.draft()): void {
      const question = text.trim();
      if (!question || this.busy() || this.opening()) return;
      this.openError.set(null);

      const now = Date.now();
      const user: ChatUserMessage = { id: newId(), role: 'user', text: question, sentAt: now };
      const answer = emptyAnswer(newId(), question, now);
      this.messages.update((list) => [...list, user, answer]);
      this.draft.set('');
      this.recalled = null;
      // The emptied value reaches the field on the next render; measure it then.
      this.afterRender(() => this.resizeInput());
      this.following.set(true);
      this.afterRender(() => this.scrollToEnd('smooth'));

      this.turn = this.chat.send(question, this.conversationId()).subscribe({
         next: (event) => this.apply(answer.id, event),
         error: (error: Error) => {
            this.flushText(answer.id);
            this.patch(answer.id, { state: 'error', error: error.message, finishedAt: Date.now() });
            this.turn = null;
         },
         complete: () => {
            this.turn = null;
         },
      });
   }

   public stop(): void {
      const last = this.messages().at(-1);
      this.turn?.unsubscribe();
      this.turn = null;
      if (last?.role === 'assistant' && last.state === 'streaming') {
         this.flushText(last.id);
         this.patch(last.id, { state: 'cancelled', finishedAt: Date.now() });
      }
   }

   /** Sends the question of a failed or stopped answer again. The server kept nothing from that turn. */
   public retry(message: ChatAssistantMessage): void {
      if (this.busy()) return;
      this.messages.update((list) => {
         const index = list.findIndex((m) => m.id === message.id);
         // Drop the failed answer and its question; `send` adds them back.
         return index > 0 ? list.slice(0, index - 1) : list;
      });
      this.send(message.question);
   }

   /** Starts over. The conversation stays on the server and can be opened again from the history. */
   public newChat(): void {
      this.stop();
      this.openSub?.unsubscribe();
      this.opening.set(null);
      this.openError.set(null);
      this.conversationId.set(null);
      this.summary.set(null);
      this.messages.set([]);
      this.draft.set('');
      this.recalled = null;
      this.afterRender(() => {
         this.resizeInput();
         this.input()?.nativeElement.focus();
      });
   }

   public openHistory(): void {
      this.history().open();
   }

   /** Shows a stored conversation; the next question continues it. */
   public openConversation(item: ChatConversationSummary): void {
      if (this.busy()) return;
      if (item.id === this.conversationId() && !this.empty()) return;
      this.openSub?.unsubscribe();
      this.opening.set(item.id);
      this.openError.set(null);
      this.openSub = this.chat.conversation(item.id).subscribe({
         next: (conversation) => {
            this.opening.set(null);
            this.openSub = null;
            this.conversationId.set(conversation.conversation.id);
            this.summary.set(conversation.conversation.summary);
            this.messages.set(
               withCollapsed(conversation.conversation.id, conversationMessages(conversation)),
            );
            this.draft.set('');
            this.recalled = null;
            this.following.set(true);
            this.afterRender(() => {
               this.resizeInput();
               this.scrollToEnd('instant');
            });
         },
         error: (error: { status?: number }) => {
            this.opening.set(null);
            this.openSub = null;
            this.openError.set(
               error?.status === 404
                  ? 'Ez a beszélgetés már nem létezik.'
                  : 'Nem sikerült megnyitni a beszélgetést.',
            );
         },
      });
   }

   /** A conversation was deleted in the history; if it is the one on screen, the chat starts over. */
   public onDeleted(id: string): void {
      forgetCollapsed(id);
      if (id === this.conversationId()) this.newChat();
   }

   public async copy(message: ChatAssistantMessage): Promise<void> {
      try {
         await navigator.clipboard.writeText(message.text);
         this.copiedId.set(message.id);
         setTimeout(() => this.copiedId.update((id) => (id === message.id ? null : id)), 1600);
      } catch {
         // Clipboard blocked (insecure origin or permission); nothing useful to tell the user.
      }
   }

   public onInput(event: Event): void {
      this.draft.set((event.target as HTMLTextAreaElement).value);
      // Editing a recalled question makes it the user's own text.
      this.recalled = null;
      this.resizeInput();
   }

   /**
    * Enter sends, Shift+Enter breaks the line; on touch keyboards Enter always breaks the line. ↑ in an empty field
    * brings back the last question, and further ↑ / ↓ step through the earlier ones, as in other chat apps.
    */
   public onKeydown(event: KeyboardEvent): void {
      if (event.isComposing) return;
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
         this.recall(event);
         return;
      }
      if (event.key !== 'Enter' || event.shiftKey) return;
      if (matchMedia('(pointer: coarse)').matches) return;
      event.preventDefault();
      this.send();
   }

   private recall(event: KeyboardEvent): void {
      if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
      const questions = this.questions();
      const showingRecalled = this.recalled !== null && this.draft() === questions[this.recalled];
      // Only take over the arrows when they would not move the caret inside the user's own text.
      if (!showingRecalled && this.draft() !== '') return;
      if (questions.length === 0) return;

      let next: number | null;
      if (event.key === 'ArrowUp') {
         next = this.recalled === null ? questions.length - 1 : Math.max(0, this.recalled - 1);
      } else {
         if (this.recalled === null) return;
         next = this.recalled + 1 < questions.length ? this.recalled + 1 : null;
      }

      event.preventDefault();
      this.recalled = next;
      this.draft.set(next === null ? '' : questions[next]);
      this.afterRender(() => {
         this.resizeInput();
         const el = this.input()?.nativeElement;
         el?.setSelectionRange(el.value.length, el.value.length);
      });
   }

   public jumpToEnd(): void {
      this.following.set(true);
      this.scrollToEnd('smooth');
   }

   // #endregion Actions

   // #region View helpers

   public steps(message: ChatAssistantMessage): ChatToolStep[] {
      return toolSteps(message.tools);
   }

   public time(value: number): string {
      return timeFormat.format(value);
   }

   public duration(message: ChatAssistantMessage): string | null {
      if (!message.finishedAt) return null;
      const seconds = (message.finishedAt - message.startedAt) / 1000;
      return seconds < 10 ? `${seconds.toFixed(1).replace('.', ',')} mp` : `${Math.round(seconds)} mp`;
   }

   public stopNotice(message: ChatAssistantMessage): StopNotice | null {
      switch (message.stopReason) {
         case 'max_tokens':
            return {
               icon: 'scissors',
               text: 'A válasz elérte a hosszkorlátot, ezért lehet, hogy félbemaradt.',
            };
         case 'refusal':
            return { icon: 'hand', text: 'Erre a kérésre nem tudok válaszolni.' };
         case 'tool_use':
            return {
               icon: 'filter',
               text: 'Túl sok lépést igényelt volna. Próbáld szűkebben megfogalmazni.',
            };
         default:
            return null;
      }
   }

   public hasEntities(message: ChatAssistantMessage): boolean {
      return (
         message.users.length +
            message.threads.length +
            message.comments.length +
            message.userImages.length +
            message.cadreSheets.length +
            message.wordClouds.length +
            message.slidingWordClouds.length +
            message.heatmaps.length +
            message.commentSearches.length +
            message.regoringSearches.length +
            message.forumActivities.length +
            message.userVotes.length +
            message.userVotesReceived.length +
            message.userVoteBalances.length >
         0
      );
   }

   // #endregion View helpers

   // #region Stream handling

   private apply(id: string, event: ChatEvent): void {
      switch (event.type) {
         case 'conversation':
            // An unknown ID (deleted meanwhile) starts a new conversation, with a title of its own.
            if (event.conversationId !== this.conversationId()) this.summary.set(null);
            this.conversationId.set(event.conversationId);
            break;
         case 'tool':
            this.update(id, (m) => ({ ...m, tools: applyToolEvent(m.tools, event) }));
            break;
         case 'text':
            this.pendingText += event.delta;
            this.frame ??= requestAnimationFrame(() => {
               this.frame = null;
               this.flushText(id);
            });
            break;
         case 'done': {
            if (this.frame !== null) cancelAnimationFrame(this.frame);
            this.frame = null;
            this.pendingText = '';
            const r = event.response;
            this.conversationId.set(r.conversationId);
            if (r.summary) this.summary.set(r.summary);
            this.patch(id, {
               ...responseFields(r),
               // The full text equals the joined deltas; take it as the final word.
               state: 'done',
               finishedAt: Date.now(),
            });
            this.followAfterRender();
            break;
         }
      }
   }

   private flushText(id: string): void {
      if (!this.pendingText) return;
      const chunk = this.pendingText;
      this.pendingText = '';
      this.update(id, (m) => ({ ...m, text: m.text + chunk }));
      this.followAfterRender();
   }

   /** Folded source parts: kept on the message and, per conversation, in this browser on their own. */
   public setCollapsed(message: ChatAssistantMessage, collapsed: string[]): void {
      this.patch(message.id, { collapsed });
      const id = this.conversationId();
      if (id) saveCollapsed(id, message, collapsed);
   }

   public patch(id: string, changes: Partial<ChatAssistantMessage>): void {
      this.update(id, (m) => ({ ...m, ...changes }));
   }

   private update(id: string, change: (message: ChatAssistantMessage) => ChatAssistantMessage): void {
      this.messages.update((list) =>
         list.map((m) => (m.id === id && m.role === 'assistant' ? change(m) : m)),
      );
   }

   // #endregion Stream handling

   private stopQuips(): void {
      if (this.quipTimer !== null) {
         clearInterval(this.quipTimer);
         this.quipTimer = null;
      }
      this.quipIndex.set(null);
   }

   // #region Layout

   /**
    * When the visible area shrinks (the keyboard opens, the field grows, the phone turns) the newest message stays
    * at the bottom, right above the composer, instead of slipping behind it. `following` still holds the state from
    * before the resize, since a resize alone does not fire a scroll event.
    */
   private keepEndInViewOnResize(): void {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => {
         if (this.following() && !this.empty()) this.scrollToEnd('instant');
      });
      observer.observe(this.appScroll.element);
      this.destroyRef.onDestroy(() => observer.disconnect());
   }

   /** Dragging the conversation while typing puts the keyboard away, like native chat apps do. */
   private dismissKeyboardOnDrag(): void {
      const el = this.host.nativeElement;
      let startY: number | null = null;
      fromEvent<TouchEvent>(el, 'touchstart', { passive: true })
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((event) => {
            const onLog = (event.target as Element | null)?.closest('.chat-log');
            startY = onLog && this.keyboardOpen() ? event.touches[0].clientY : null;
         });
      fromEvent<TouchEvent>(el, 'touchmove', { passive: true })
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((event) => {
            if (startY === null || Math.abs(event.touches[0].clientY - startY) < DISMISS_DRAG) return;
            startY = null;
            const input = this.input()?.nativeElement;
            if (input && document.activeElement === input) input.blur();
         });
   }

   private followAfterRender(): void {
      if (this.following()) this.afterRender(() => this.scrollToEnd('instant'));
   }

   private afterRender(fn: () => void): void {
      afterNextRender(fn, { injector: this.injector });
   }

   private nearBottom(): boolean {
      return this.appScroll.isNearBottom(FOLLOW_THRESHOLD);
   }

   private scrollToEnd(behavior: ScrollBehavior): void {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.appScroll.scrollTo({
         top: this.appScroll.element.scrollHeight,
         behavior: reduced ? 'instant' : behavior,
      });
   }

   /**
    * The field grows with its text up to a few lines, then scrolls. The scrollbar is only switched on past that
    * limit: the line height is fractional and `scrollHeight` is rounded, which otherwise leaves a sub-pixel overflow
    * that Windows' classic scrollbars show on every line.
    */
   private resizeInput(): void {
      const el = this.input()?.nativeElement;
      if (!el) return;
      const style = getComputedStyle(el);
      const line = parseFloat(style.lineHeight) || 22;
      const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const rows = this.keyboardOpen() ? MAX_INPUT_ROWS_KEYBOARD : MAX_INPUT_ROWS;
      const max = Math.ceil(line * rows + padding);

      el.style.overflowY = 'hidden';
      el.style.height = 'auto';
      const content = Math.ceil(el.scrollHeight);
      el.style.height = `${Math.min(content, max)}px`;
      el.style.overflowY = content > max ? 'auto' : 'hidden';
   }

   // #endregion Layout
}

function newId(): string {
   return typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
