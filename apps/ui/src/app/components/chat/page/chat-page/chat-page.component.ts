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
   input,
   linkedSignal,
   signal,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type {
   ChatAssistantMessage,
   ChatCommand,
   ChatConversationSummary,
   ChatEvent,
   ChatMention,
   ChatMessage,
   ChatOutgoing,
   ChatPrompt,
   ChatSuggestItem,
   ChatSuggestNote,
   ChatToolStep,
   ChatUserMessage,
   ForumMention,
   UserMention,
} from '@app/types/chat.type';
import {
   CHAT_WAITING_QUIPS,
   conversationMessages,
   emptyAnswer,
   forgetCollapsed,
   loadChat,
   markdownBlocks,
   nextQuip,
   quipHoldMs,
   typeDelay,
   responseFields,
   saveChat,
   saveCollapsed,
   withCollapsed,
} from '@helpers/chat.helper';
import {
   MENTION_MIN_CHARS,
   buildCommandMessage,
   commandParamsSpec,
   composerContext,
   highlight,
   initialParams,
   matchForums,
   matchPrompts,
   mentionKind,
   promptHint,
   promptIcon,
   promptLabel,
   splitCommand,
   takesMention,
   typedCommand,
} from '@helpers/chat-command.helper';
import { applyToolEvent, toolSteps } from '@helpers/chat-tool.helper';
import { AppScrollService } from '@services/app-scroll.service';
import { ChatDataService } from '@services/data/chat-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { VisualViewportService } from '@services/visual-viewport.service';
import {
   Subscription,
   catchError,
   debounceTime,
   distinctUntilChanged,
   fromEvent,
   map,
   of,
   startWith,
   switchMap,
} from 'rxjs';
import { ChatBackfillChoiceComponent } from '../../blocks/choices/chat-backfill-choice.component';
import { ChatDisqusBlockChoiceComponent } from '../../blocks/choices/chat-disqus-block-choice.component';
import { ChatUserChoiceComponent } from '../../blocks/choices/chat-user-choice.component';
import { ChatEntitiesComponent } from '../../blocks/chat-entities/chat-entities.component';
import { ChatHistoryComponent } from '../chat-history/chat-history.component';
import { ChatMarkdownPipe } from '../../shared/chat-markdown.pipe';
import { ChatSuggestComponent } from '../../composer/chat-suggest.component';
import { ChatCommandParamsComponent } from '../../composer/chat-command-params.component';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { ChatUserActionsComponent } from '../../blocks/actions/chat-user-actions.component';
import { ChatForumActionsComponent } from '../../blocks/actions/chat-forum-actions.component';
import { ForumGlyphComponent } from '../../../forum-glyph/forum-glyph.component';

/** Distance from the bottom (px) within which new text keeps the view pinned to the end. */
const FOLLOW_THRESHOLD = 160;
const MAX_INPUT_ROWS = 8;
/** With the on-screen keyboard up a phone shows little of the chat; the field leaves room for the answer. */
const MAX_INPUT_ROWS_KEYBOARD = 4;
/** A drag over the conversation longer than this (px) puts the on-screen keyboard away, as in chat apps. */
const DISMISS_DRAG = 12;
const NARROW_QUERY = '(max-width: 575.98px)';
/** Pause in typing (ms) before the users matching an `@` mention are looked up. */
const MENTION_DEBOUNCE_MS = 200;
const SUGGEST_LIST_ID = 'chat-suggest-list';

const timeFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });

type StopNotice = { icon: 'scissors' | 'hand' | 'filter'; text: string };

type PromptsState = { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; prompts: ChatPrompt[] };

type MentionState =
   | { status: 'idle' }
   | { status: 'loading'; query: string }
   | { status: 'error'; query: string }
   | { status: 'ready'; query: string; users: UserMention[] };

/** The forums of the `@` menu: loaded once, the first time it opens, and filtered here as the user types. */
type ForumsState = { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; forums: ForumMention[] };

@Component({
   selector: 'regor-chat-page',
   templateUrl: './chat-page.component.html',
   styleUrls: ['./chat-page.component.scss'],
   imports: [
      FaIconComponent,
      ChatBackfillChoiceComponent,
      ChatCommandParamsComponent,
      ChatDisqusBlockChoiceComponent,
      ChatUserChoiceComponent,
      ChatEntitiesComponent,
      ChatHistoryComponent,
      ChatMarkdownPipe,
      ChatSuggestComponent,
      ChatUserActionsComponent,
      ChatForumActionsComponent,
      ForumGlyphComponent,
      ProfilePictureDirective,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
   host: { '[class.standalone]': 'standalone()' },
})
export class ChatPageComponent {
   /**
    * Shown in the full-screen Hector layout (`ChatWorkspaceComponent`), which has the title, the history and a
    * new conversation in its own header and sidebar; the page then leaves out its floating bar.
    */
   public readonly standalone = input(false);

   private readonly chat = inject(ChatDataService);
   private readonly injector = inject(Injector);
   private readonly destroyRef = inject(DestroyRef);
   private readonly appScroll = inject(AppScrollService);
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

   /** The on-screen keyboard is up: the layout gets compact and the field shorter. */
   public readonly keyboardOpen = inject(VisualViewportService).keyboardOpen;

   private readonly input = viewChild<ElementRef<HTMLTextAreaElement>>('input');
   private readonly chatEl = viewChild.required<ElementRef<HTMLElement>>('chat');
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

   // #region Composer state

   /** The slash command picked for the message, shown as a chip before the field. */
   public readonly commandChip = signal<ChatPrompt | null>(null);
   /** The user or forum picked from the `@` menu, shown as a chip; it fills the command's `userId` / `forumId`. */
   public readonly mentionChip = signal<ChatMention | null>(null);
   /** What the command's `@` mention picks (`/user`: a user, `/forum`: a forum), if it takes one. */
   public readonly mentionKind = computed(() => mentionKind(this.commandChip()));
   /** The command's parameter bar (`/last_active_threads`, `/last_active_users`), when it has one. */
   public readonly paramsSpec = computed(() => commandParamsSpec(this.commandChip()));
   /** The values picked in the parameter bar, by argument name. */
   public readonly commandParams = signal<Record<string, string>>({});
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), {
      initialValue: [],
   });
   /** Where the caret is in the field; the menus follow what is right before it. */
   private readonly caret = signal(0);
   /** The field has focus; the menu only shows then. */
   private readonly focused = signal(false);
   /** Esc closed the menu; typing opens it again. */
   private readonly menuDismissed = signal(false);
   private readonly promptsState = signal<PromptsState>({ status: 'idle' });
   public readonly suggestListId = SUGGEST_LIST_ID;

   private readonly context = computed(() =>
      composerContext(this.draft(), this.caret(), this.commandChip(), this.mentionChip()),
   );
   /** The text after `@` while a user is being picked; null otherwise. */
   private readonly mentionQuery = computed(() => {
      const context = this.context();
      return context.kind === 'mention' && this.mentionKind() === 'user' ? context.query.trim() : null;
   });
   private readonly mentionState = signal<MentionState>({ status: 'idle' });
   private readonly forumsState = signal<ForumsState>({ status: 'idle' });

   private readonly promptMatches = computed(() => {
      const context = this.context();
      const state = this.promptsState();
      if (context.kind !== 'command' || state.status !== 'ready') return [];
      return matchPrompts(state.prompts, context.query);
   });
   private readonly mentionMatches = computed(() => {
      const state = this.mentionState();
      return state.status === 'ready' && state.query === this.mentionQuery() ? state.users : [];
   });
   private readonly forumMatches = computed(() => {
      const context = this.context();
      const state = this.forumsState();
      if (context.kind !== 'mention' || this.mentionKind() !== 'forum' || state.status !== 'ready') return [];
      return matchForums(state.forums, context.query);
   });

   /** The menu above the field, or null when it is closed. */
   public readonly suggest = computed((): {
      heading: string;
      glyph: '/' | '@';
      items: ChatSuggestItem[];
      note: ChatSuggestNote | null;
   } | null => {
      if (!this.focused() || this.menuDismissed() || this.busy()) return null;
      const context = this.context();
      if (context.kind === 'command') {
         const state = this.promptsState();
         const items = this.promptMatches().map(
            (p): ChatSuggestItem => ({
               id: p.name,
               code: `/${p.name}`,
               title: highlight(promptLabel(p), context.query),
               subtitle: promptHint(p),
               icon: promptIcon(p),
               avatar: null,
               forum: null,
               badge: null,
            }),
         );
         const note: ChatSuggestNote | null =
            state.status === 'loading' || state.status === 'idle'
               ? { kind: 'loading', text: 'Parancsok betöltése…' }
               : state.status === 'error'
                 ? { kind: 'error', text: 'Nem sikerült betölteni a parancsokat.' }
                 : items.length === 0
                   ? { kind: 'empty', text: 'Nincs ilyen parancs.' }
                   : null;
         return { heading: 'Parancsok', glyph: '/', items, note };
      }
      if (context.kind === 'mention' && this.mentionKind() === 'forum') {
         const query = context.query.trim();
         const state = this.forumsState();
         const items = this.forumMatches().map(
            (f): ChatSuggestItem => ({
               id: f.forumId,
               code: null,
               title: highlight(f.name, query),
               subtitle: f.forumId,
               icon: 'landmark',
               avatar: null,
               forum: f.forumId,
               badge: null,
            }),
         );
         const note: ChatSuggestNote | null =
            state.status === 'loading' || state.status === 'idle'
               ? { kind: 'loading', text: 'Fórumok betöltése…' }
               : state.status === 'error'
                 ? { kind: 'error', text: 'A fórumkereső most nem érhető el.' }
                 : items.length === 0
                   ? { kind: 'empty', text: query ? `Nincs „${query}” nevű fórum.` : 'Nincs aktív fórum.' }
                   : null;
         return { heading: 'Fórumok', glyph: '@', items, note };
      }
      if (context.kind === 'mention') {
         const query = context.query.trim();
         const state = this.mentionState();
         const items = this.mentionMatches().map(
            (u): ChatSuggestItem => ({
               id: u.userId,
               code: null,
               title: highlight(u.name, query),
               subtitle:
                  [u.username ? `@${u.username}` : null, u.disqusName !== u.name ? u.disqusName : null]
                     .filter(Boolean)
                     .join(' · ') || null,
               icon: 'user',
               avatar: u.username,
               forum: null,
               badge: u.label,
            }),
         );
         let note: ChatSuggestNote | null = null;
         if (query.length < MENTION_MIN_CHARS.user) {
            note = { kind: 'hint', text: 'Írd be a felhasználó nevét (legalább 2 betű).' };
         } else if (state.status === 'error' && state.query === query) {
            note = { kind: 'error', text: 'A felhasználókereső most nem érhető el.' };
         } else if (state.status === 'ready' && state.query === query && items.length === 0) {
            note = { kind: 'empty', text: `Nincs „${query}” nevű felhasználó.` };
         } else if (items.length === 0 || state.status === 'loading') {
            note = items.length === 0 ? { kind: 'loading', text: 'Keresés…' } : null;
         }
         return { heading: 'Felhasználók', glyph: '@', items, note };
      }
      return null;
   });
   /** The highlighted menu entry; back to the first whenever the entries change. */
   public readonly suggestActive = linkedSignal<string, number>({
      source: () => (this.suggest()?.items ?? []).map((item) => item.id).join('\n'),
      computation: () => 0,
   });
   public readonly activeDescendant = computed(() => {
      const items = this.suggest()?.items ?? [];
      return items.length > 0 ? `${SUGGEST_LIST_ID}-${this.suggestActive()}` : null;
   });

   // #endregion Composer state

   public readonly busy = computed(() => {
      const last = this.messages().at(-1);
      return last?.role === 'assistant' && last.state === 'streaming';
   });
   public readonly canSend = computed(() => {
      if (this.busy()) return false;
      const command = this.commandChip();
      if (!command) return this.draft().trim().length > 0;
      // `/user` and `/forum` need a user or forum, picked or typed; the other commands run as they are.
      return !takesMention(command) || !!this.mentionChip() || this.draft().replace('@', '').trim().length > 0;
   });
   public readonly empty = computed(() => this.messages().length === 0);
   /** A new pick each time the welcome screen opens (page load or "Új beszélgetés"). */
   /** Phones get a short placeholder: the long one wraps to two lines in the one-line field. */
   private readonly narrow = signal(matchMedia(NARROW_QUERY).matches);
   public readonly placeholder = computed(() => {
      const command = this.commandChip();
      const spec = this.paramsSpec();
      if (spec) return spec.placeholder;
      const kind = this.mentionKind();
      if (kind) {
         if (this.mentionChip()) return 'Mit csináljak vele? Üresen: a választó';
         return kind === 'forum' ? '@ és a fórum neve…' : '@ és a felhasználó neve…';
      }
      if (command) {
         const args = command.arguments.map((a) => `${a.name}=…`).join(' ');
         return args ? `Nem kötelező: ${args}` : 'Mehet…';
      }
      return this.narrow() ? 'Kérdezz bármit, vagy / parancs…' : 'Kérdezz bármit, vagy írj / jelet a parancsokhoz…';
   });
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
   /** The quip being typed out, like on a typewriter, and the finished one above it. */
   public readonly typedQuip = signal('');
   public readonly previousQuip = signal<string | null>(null);
   private quipIndex: number | null = null;

   private turn: Subscription | null = null;
   private openSub: Subscription | null = null;
   private quipTimer: ReturnType<typeof setTimeout> | null = null;
   /** Text deltas wait here and are applied once per frame: re-rendering Markdown per token would stutter. */
   private pendingText = '';
   private frame: number | null = null;
   /** The conversation waits here to be written to storage when the browser is idle. */
   private pendingSave: (() => void) | null = null;
   private saveHandle: number | null = null;
   /** The streaming answer was stored once (question and empty answer); its growing text is not, until it is done. */
   private savedStreaming = false;

   constructor() {
      const stored = loadChat();
      if (stored) {
         this.messages.set(withCollapsed(stored.conversationId, stored.messages));
         this.conversationId.set(stored.conversationId);
         this.summary.set(stored.summary ?? null);
      }

      // Stored when idle, and only once while an answer streams: serializing the whole conversation for every
      // frame of text was the main cost of a long answer.
      effect(() => {
         const id = this.conversationId();
         const summary = this.summary();
         const messages = this.messages();
         const streaming = this.busy();
         if (streaming && this.savedStreaming) return;
         this.savedStreaming = streaming;
         this.scheduleSave(() => saveChat(id, summary, messages));
      });
      fromEvent(window, 'pagehide')
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.flushSave());


      // Quips are typed out one after another, each held as long as it takes to read, until the first words arrive.
      effect(() => {
         if (this.waiting()) {
            if (this.quipTimer !== null) return;
            this.previousQuip.set(null);
            this.typeNextQuip();
         } else {
            this.stopQuips();
         }
      });

      this.destroyRef.onDestroy(() => {
         this.flushSave();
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

      // The `/` menu needs the commands: they are loaded the first time it opens, once per session.
      effect(() => {
         if (this.context().kind === 'command' && this.promptsState().status === 'idle') this.loadPrompts();
      });

      // The `@` menu of `/forum` lists every active forum: loaded the first time it opens, once per session.
      effect(() => {
         const status = this.forumsState().status;
         if (this.context().kind === 'mention' && this.mentionKind() === 'forum' && status === 'idle') {
            this.loadForums();
         }
      });

      // The users matching the `@` mention, a moment after typing stops; a newer query cancels the older one.
      toObservable(this.mentionQuery)
         .pipe(
            debounceTime(MENTION_DEBOUNCE_MS),
            distinctUntilChanged(),
            switchMap((query) => {
               if (query === null || query.length < MENTION_MIN_CHARS.user) {
                  return of<MentionState>({ status: 'idle' });
               }
               return this.chat.mentionUsers(query).pipe(
                  map((users): MentionState => ({ status: 'ready', query, users })),
                  catchError(() => of<MentionState>({ status: 'error', query })),
                  startWith<MentionState>({ status: 'loading', query }),
               );
            }),
            takeUntilDestroyed(),
         )
         .subscribe((state) => {
            // Keep the last list on screen while the next one loads, so the menu does not flicker per keystroke.
            if (state.status === 'loading' && this.mentionState().status === 'ready') return;
            this.mentionState.set(state);
         });

      afterNextRender(() => {
         // `#content`, the page's scroll container: the shell's, or the full-screen layout's own, which is only in the
         // document once the page has rendered.
         this.appScroll
            .scroll$()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.following.set(this.nearBottom()));
         this.resizeInput();
         this.scrollToEnd('instant');
         this.keepEndInViewOnResize();
         this.followGrowth();
         this.dismissKeyboardOnDrag();
      });
   }

   // #region Actions

   /** Sends what the composer holds: the text, and the command and user of the chips. */
   public submit(): void {
      if (!this.canSend() || this.opening()) return;
      const command = this.commandChip();
      if (!command) {
         this.send(this.draft());
         return;
      }
      const mention = this.mentionChip();
      // A lone `@` left over from picking the command is not part of the message.
      const rest = this.draft().replace(/(^|\s)@\s*$/, '');
      const forums = new Map((this.watchedForums() ?? []).map((forum) => [forum.disqusID, forum.name]));
      const built = buildCommandMessage(command, mention, rest, this.commandParams(), (forumId) =>
         forums.get(forumId) || forumId,
      );
      this.clearChips();
      this.send(built.message, built.command);
   }

   /** The sent message being edited, and its text so far. */
   public readonly editingId = signal<string | null>(null);
   public readonly editText = signal('');

   /** A message can be edited when it was stored as a turn of the conversation and is not a slash command. */
   public canEdit(message: ChatUserMessage): boolean {
      return !this.busy() && !this.opening() && !!this.conversationId() && !this.commandOf(message.text) && this.turnIndex(message.id) !== null;
   }

   /** The server's `index` of the turn a user message started: the answered turns before it. Null when it has no stored answer. */
   private turnIndex(userId: string): number | null {
      const list = this.messages();
      const at = list.findIndex((m) => m.id === userId);
      const answer = list[at + 1];
      if (at < 0 || answer?.role !== 'assistant' || answer.state !== 'done') return null;
      return list.slice(0, at).filter((m) => m.role === 'assistant' && m.state === 'done').length;
   }

   public startEdit(message: ChatUserMessage): void {
      if (!this.canEdit(message)) return;
      this.editText.set(message.text);
      this.editingId.set(message.id);
   }

   public cancelEdit(): void {
      this.editingId.set(null);
   }

   public submitEdit(): void {
      const id = this.editingId();
      const text = this.editText().trim();
      if (!id || !text) return;
      const index = this.turnIndex(id);
      if (index === null) return;
      this.editingId.set(null);
      this.send(text, null, index, id);
   }

   public send(
      text = this.draft(),
      command: ChatCommand | null = null,
      editTurnIndex: number | null = null,
      editFromId: string | null = null,
   ): void {
      const question = text.trim();
      if (!question || this.busy() || this.opening()) return;
      this.openError.set(null);
      // An edit replaces the turn and the ones after it only when the new answer is done; until then the old
      // messages are kept to put back if it fails.
      const before = this.messages();

      const now = Date.now();
      const user: ChatUserMessage = { id: newId(), role: 'user', text: question, sentAt: now };
      const answer = { ...emptyAnswer(newId(), question, now), command };
      this.messages.update((list) => {
         const from = editFromId ? list.findIndex((m) => m.id === editFromId) : -1;
         return [...(from >= 0 ? list.slice(0, from) : list), user, answer];
      });
      if (editFromId === null) this.draft.set('');
      this.recalled = null;
      // The emptied value reaches the field on the next render; measure it then.
      this.afterRender(() => this.resizeInput());
      this.following.set(true);
      this.afterRender(() => this.scrollToEnd('smooth'));

      this.turn = this.chat.send(question, this.conversationId(), command, editTurnIndex).subscribe({
         next: (event) => this.apply(answer.id, event),
         error: (error: Error) => {
            this.turn = null;
            if (editFromId !== null) {
               // The server changed nothing: the conversation is as it was.
               this.messages.set(before);
               this.openError.set(error.message);
               return;
            }
            this.flushText(answer.id);
            this.patch(answer.id, { state: 'error', error: error.message, finishedAt: Date.now() });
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
   /** An action of a card (`/forum`'s actions): its message, and the command it carries, if any. */
   public sendAction(action: ChatOutgoing): void {
      this.send(action.message, action.command);
   }

   public retry(message: ChatAssistantMessage): void {
      if (this.busy()) return;
      this.messages.update((list) => {
         const index = list.findIndex((m) => m.id === message.id);
         // Drop the failed answer and its question; `send` adds them back.
         return index > 0 ? list.slice(0, index - 1) : list;
      });
      this.send(message.question, message.command ?? null);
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
      this.clearChips();
      this.recalled = null;
      this.afterRender(() => {
         this.resizeInput();
         this.input()?.nativeElement.focus();
      });
   }

   /** Puts a question in the field without sending it (`/chat?q=…` from elsewhere in the app). */
   public prefill(text: string): void {
      const value = text.trim();
      if (!value || this.busy()) return;
      this.clearChips();
      this.setDraft(value, value.length);
      this.afterRender(() => this.input()?.nativeElement.focus());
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
            this.clearChips();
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

   private pressTimer: ReturnType<typeof setTimeout> | null = null;

   /** A touch on a message: held for half a second, it copies the message. Moving or lifting the finger cancels. */
   public pressStart(message: ChatMessage): void {
      this.pressEnd();
      this.pressTimer = setTimeout(() => {
         this.pressTimer = null;
         navigator.vibrate?.(30);
         void this.copy(message);
      }, 500);
   }

   public pressEnd(): void {
      if (this.pressTimer !== null) clearTimeout(this.pressTimer);
      this.pressTimer = null;
   }

   public async copy(message: ChatMessage): Promise<void> {
      try {
         await navigator.clipboard.writeText(message.text);
         this.copiedId.set(message.id);
         setTimeout(() => this.copiedId.update((id) => (id === message.id ? null : id)), 1600);
      } catch {
         // Clipboard blocked (insecure origin or permission); nothing useful to tell the user.
      }
   }

   public onInput(event: Event): void {
      const el = event.target as HTMLTextAreaElement;
      this.menuDismissed.set(false);
      // `/user ` typed out in full becomes the chip, as if it was picked from the menu.
      const state = this.promptsState();
      const typed = this.commandChip()
         ? null
         : typedCommand(el.value, state.status === 'ready' ? state.prompts : null);
      if (typed) {
         this.pickPrompt(typed.prompt, typed.rest);
         return;
      }
      this.draft.set(el.value);
      this.caret.set(el.selectionStart ?? el.value.length);
      // Editing a recalled question makes it the user's own text.
      this.recalled = null;
      this.resizeInput();
   }

   /** The caret moved without typing (a click, the arrows, a selection): the menu follows it. */
   public onCaret(event: Event): void {
      const el = event.target as HTMLTextAreaElement;
      this.caret.set(el.selectionStart ?? el.value.length);
   }

   public onFocus(focused: boolean): void {
      if (focused) {
         this.focused.set(true);
         return;
      }
      // A tap on the menu can blur the field for a moment on touch screens; the menu waits for the tap to land.
      setTimeout(() => this.focused.set(document.activeElement === this.input()?.nativeElement), 150);
   }

   /** The `/` button: starts a command, for phones whose keyboard hides the slash. */
   public startCommand(): void {
      if (this.commandChip()) return;
      const draft = this.draft();
      if (!draft.startsWith('/')) this.setDraft(`/${draft.trimStart()}`, 1);
      this.menuDismissed.set(false);
      this.input()?.nativeElement.focus();
   }

   /** An entry of the menu was picked (clicked, tapped, or Enter / Tab). */
   public pickSuggestion(index: number): void {
      const context = this.context();
      if (context.kind === 'command') {
         const prompt = this.promptMatches()[index];
         if (prompt) this.pickPrompt(prompt, this.draft().slice(this.caret()));
      } else if (context.kind === 'mention' && this.mentionKind() === 'forum') {
         const forum = this.forumMatches()[index];
         if (forum) this.pickMention({ kind: 'forum', ...forum }, context.start);
      } else if (context.kind === 'mention') {
         const user = this.mentionMatches()[index];
         if (user) this.pickMention({ kind: 'user', ...user }, context.start);
      }
   }

   public removeMention(): void {
      const mention = this.mentionChip();
      if (!mention) return;
      this.mentionChip.set(null);
      // Back to text, so a near miss can be corrected instead of typed again.
      this.setDraft(`@${mention.name}${this.draft() ? ' ' + this.draft() : ''}`, mention.name.length + 1);
      this.input()?.nativeElement.focus();
   }

   public removeCommand(): void {
      if (!this.commandChip()) return;
      const mention = this.mentionChip();
      this.clearChips();
      const rest = `${mention ? `@${mention.name} ` : ''}${this.draft().replace(/^@\s*$/, '')}`.trim();
      this.setDraft(rest, rest.length);
      this.input()?.nativeElement.focus();
   }

   private pickPrompt(prompt: ChatPrompt, rest: string): void {
      this.commandChip.set(prompt);
      this.mentionChip.set(null);
      const spec = commandParamsSpec(prompt);
      this.commandParams.set(spec ? initialParams(spec) : {});
      // After a failed load, picking the command again tries again.
      if (this.forumsState().status === 'error') this.forumsState.set({ status: 'idle' });
      this.menuDismissed.set(false);
      // `/user` and `/forum` go on with the `@` already typed, so the menu opens with the first letters.
      const text = takesMention(prompt) && !rest.trim() ? '@' : rest.trimStart();
      this.setDraft(text, takesMention(prompt) && text === '@' ? 1 : 0);
   }

   private pickMention(mention: ChatMention, start: number): void {
      const draft = this.draft();
      const rest = (draft.slice(0, start) + draft.slice(this.caret())).trim();
      this.mentionChip.set(mention);
      this.setDraft(rest, rest.length);
   }

   private clearChips(): void {
      this.commandChip.set(null);
      this.mentionChip.set(null);
      this.commandParams.set({});
      this.menuDismissed.set(false);
   }

   /** Sets the field's text and caret; the value reaches the field on the next render. */
   private setDraft(text: string, caret: number): void {
      this.draft.set(text);
      this.caret.set(caret);
      this.recalled = null;
      this.afterRender(() => {
         const el = this.input()?.nativeElement;
         if (!el) return;
         el.value = text;
         el.setSelectionRange(caret, caret);
         this.resizeInput();
      });
   }

   private loadPrompts(): void {
      this.promptsState.set({ status: 'loading' });
      this.chat
         .prompts()
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe({
            next: (prompts) => this.promptsState.set({ status: 'ready', prompts }),
            error: () => this.promptsState.set({ status: 'error' }),
         });
   }

   private loadForums(): void {
      this.forumsState.set({ status: 'loading' });
      this.chat
         .mentionForums()
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe({
            next: (forums) => this.forumsState.set({ status: 'ready', forums }),
            error: () => this.forumsState.set({ status: 'error' }),
         });
   }

   /** Arrows, Enter, Tab and Esc while the menu is open; Backspace at the start of the field removes the last chip. */
   private onSuggestKey(event: KeyboardEvent): boolean {
      const suggest = this.suggest();
      const count = suggest?.items.length ?? 0;
      if (suggest) {
         switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp':
               if (count === 0) return false;
               event.preventDefault();
               this.suggestActive.update(
                  (i) => (i + (event.key === 'ArrowDown' ? 1 : count - 1)) % count,
               );
               return true;
            case 'Enter':
            case 'Tab':
               if (count === 0 || event.shiftKey) return false;
               event.preventDefault();
               this.pickSuggestion(this.suggestActive());
               return true;
            case 'Escape':
               event.preventDefault();
               this.menuDismissed.set(true);
               return true;
         }
      }
      if (event.key === 'Backspace') {
         const el = event.target as HTMLTextAreaElement;
         if (el.selectionStart !== 0 || el.selectionEnd !== 0) return false;
         if (this.mentionChip()) {
            event.preventDefault();
            this.removeMention();
            return true;
         }
         if (this.commandChip()) {
            event.preventDefault();
            this.removeCommand();
            return true;
         }
      }
      if (event.key === 'Escape' && this.commandChip() && !this.draft().replace('@', '').trim()) {
         event.preventDefault();
         this.removeCommand();
         return true;
      }
      return false;
   }

   /**
    * Enter sends, Shift+Enter breaks the line; on touch keyboards Enter always breaks the line. ↑ in an empty field
    * brings back the last question, and further ↑ / ↓ step through the earlier ones, as in other chat apps.
    */
   public onKeydown(event: KeyboardEvent): void {
      if (event.isComposing) return;
      if (this.onSuggestKey(event)) return;
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
         this.recall(event);
         return;
      }
      if (event.key !== 'Enter' || event.shiftKey) return;
      if (matchMedia('(pointer: coarse)').matches) return;
      event.preventDefault();
      this.submit();
   }

   private recall(event: KeyboardEvent): void {
      if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
      if (this.commandChip()) return;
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

   /** A sent message's leading slash command, shown as a chip in the bubble. */
   public commandOf(text: string): { command: string; rest: string } | null {
      return splitCommand(text);
   }

   /** A streaming answer in blocks: the finished ones keep their HTML, only the last one is rendered again per frame. */
   public streamBlocks(text: string): string[] {
      return markdownBlocks(text);
   }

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
            (message.placesMaps?.length ?? 0) +
            message.commentSearches.length +
            message.regoringSearches.length +
            message.forumActivities.length +
            message.userVotes.length +
            message.userVotesReceived.length +
            message.userVoteBalances.length +
            message.lastActiveUsers.length +
            message.lastActiveThreads.length >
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
      // Growing text keeps the end in view through `followGrowth`, without a forced layout per frame.
      this.update(id, (m) => ({ ...m, text: m.text + chunk }));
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

   /** Types the next quip character by character, then waits for it to be read and moves on to the next one. */
   private typeNextQuip(): void {
      this.quipIndex = nextQuip(this.quipIndex);
      const quip = CHAT_WAITING_QUIPS[this.quipIndex];
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let length = reduceMotion ? quip.length : 0;
      this.typedQuip.set(quip.slice(0, length));

      const step = (): void => {
         if (length >= quip.length) {
            this.quipTimer = setTimeout(() => {
               this.previousQuip.set(quip);
               this.typeNextQuip();
            }, quipHoldMs(quip));
            return;
         }
         length++;
         this.typedQuip.set(quip.slice(0, length));
         this.quipTimer = setTimeout(step, typeDelay(quip.slice(0, length)));
      };
      this.quipTimer = setTimeout(step, reduceMotion ? 0 : 250);
   }

   private stopQuips(): void {
      if (this.quipTimer !== null) {
         clearTimeout(this.quipTimer);
         this.quipTimer = null;
      }
      this.quipIndex = null;
      this.typedQuip.set('');
      this.previousQuip.set(null);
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

   /**
    * Whatever makes the conversation taller (streamed text, a chart or map that finishes loading, a message off-screen
    * getting its real height) keeps the newest message at the bottom while the reader follows it. The observer runs
    * after layout and before paint, so the scroll lands in the same frame.
    */
   private followGrowth(): void {
      if (typeof ResizeObserver === 'undefined') return;
      let height = 0;
      const observer = new ResizeObserver(([entry]) => {
         const next = entry.contentRect.height;
         const grew = next > height;
         height = next;
         if (grew && this.following() && !this.empty()) this.scrollToEnd('instant');
      });
      observer.observe(this.chatEl().nativeElement);
      this.destroyRef.onDestroy(() => observer.disconnect());
   }

   private scheduleSave(save: () => void): void {
      this.pendingSave = save;
      if (this.saveHandle !== null) return;
      const run = () => {
         this.saveHandle = null;
         this.flushSave();
      };
      this.saveHandle =
         typeof requestIdleCallback === 'function'
            ? requestIdleCallback(run, { timeout: 1000 })
            : window.setTimeout(run, 200);
   }

   private flushSave(): void {
      if (this.saveHandle !== null) {
         if (typeof cancelIdleCallback === 'function') cancelIdleCallback(this.saveHandle);
         else clearTimeout(this.saveHandle);
         this.saveHandle = null;
      }
      const save = this.pendingSave;
      this.pendingSave = null;
      save?.();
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
