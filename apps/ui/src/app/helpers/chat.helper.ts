import type {
   ChatAssistantMessage,
   ChatCommentSearch,
   ChatConversation,
   ChatConversationSummary,
   ChatMessage,
   ChatResponse,
   StoredChat,
} from '@app/types/chat.type';
import { simpleQuery } from '@helpers/comment-query.helper';
import { Marked, type Tokens } from 'marked';

// #region Waiting quips

/** Shown in turn while an answer is on its way and no text has arrived yet. */
export const CHAT_WAITING_QUIPS: readonly string[] = [
   'Dolgozom rajta, nem úgy, mint Káosz XD',
   'Túrom a kommenteket. Káosz szerint ez már kizsákmányolás XD',
   'Haladok. Káosz szerint a munka a burzsoázia találmánya XD',
   'Számolok. Káosz ötéves tervet írna róla, amit sosem kezdene el XD',
   'Még pár másodperc. Káosz ennyi idő alatt három cigiszünetet tart XD',
   'Szorgosan olvasok, Káosz még mindig a sztrájkot szervezi XD',
   'Lekérdezek. Káosz épp kollektivizálta a kanapét XD',
   'Dolgozom. Káosz szerint ez az elidegenedés tankönyvi esete XD',
   'Keresgélek. Káosz a Tőke második kötetét nem olvassa, elvből XD',
   'Haladok. Káosz a normát úgy teljesíti, hogy előbb leszavaztatja XD',
   'Számolok. Káosz szerint a pontosság kispolgári csökevény XD',
   'Keresem. Káosz brigádnaplójában ma is csak ennyi áll: „megbeszélés” XD',
   'Olvasom a kommenteket. Káosz ezt is fusiban csinálná, munkaidőben XD',
   'Még egy pillanat. Káosz közben bizottságot alakít a pillanatok elosztására XD',
   'Dolgozom. Káosz élmunkás lett: ő pihent a legtöbbet a negyedévben XD',
   'Gyűjtöm az adatot. Káosz szerint az adat a népé, tehát ne nyúljak hozzá XD',
   'Keresem. Káosz a hiánygazdaságot egymaga tartja fenn, a saját teljesítményével XD',
   'Rakom össze a választ. Káosznál a válasz csak a tervben létezik, a gyakorlatban nem XD',
   'Szorgoskodom. Káosz Sztahanov ellentéte: egy műszak alatt kettőt alszik XD',
   'Elemzek. Káosz dialektikusan bebizonyította, hogy a munka és a kanapé egysége a kanapé XD',
   'Mindjárt kész. Káosz ötéves terve a hatodik évében jár, még mindig a tervezési fázisban XD',
   'Dolgozom. Ők úgy tesznek, mintha fizetnék Káoszt, Káosz meg úgy se tesz, mintha dolgozna XD',
   'Kutakodom. Káosz a munkaversenyt is bojkottálja: versenyezni kapitalista dolog XD',
   'Türelem. Káosz a türelmet is államosította, azóta hiánycikk XD',
   'Dolgozom. Káosz ma is a munkásosztály élcsapata, csak leghátul pihen XD',
   'Keresek. Káosz ezt is a KGST-re bízná, szállítás valamikor 1992-ben XD',
   'Gépelek. Káosz május elsején felvonul, utána május végéig kipiheni XD',
   'Feldolgozom. Káosz feldolgozni csak a sérelmeit szokta, azokat is bizottságban XD',
   'Lapozok. Káosz a lapozást túlóraként számolná el, pótlékkal XD',
   'Ások a mélyben. Káosz szerint az ásás a kolhozé, ő csak felügyel XD',
   'Haladok. Káosz a reggeli ébresztőt a dolgozó nép elleni merényletnek tartja XD',
   'Elemzem. Káosz a produktivitást ellenforradalmi tevékenységnek minősítette XD',
   'Nézem a thread-eket. Káosz szerint a sorban állás az egyetlen becsületes munka XD',
   'Összesítek. Káosz a többletértéket úgy kerüli el, hogy értéket se termel XD',
   'Szűrök. Káosz szerint a hatékonyság a Nyugat dekadens trükkje XD',
   'Dolgozom. Káosz önkritikát gyakorol: napi nyolc órában, fekve XD',
];

/** A random quip index, never the same as `previous`. */
export function nextQuip(previous: number | null): number {
   if (CHAT_WAITING_QUIPS.length < 2) return 0;
   let next = Math.floor(Math.random() * CHAT_WAITING_QUIPS.length);
   if (next === previous) next = (next + 1) % CHAT_WAITING_QUIPS.length;
   return next;
}

// #endregion Waiting quips

// #region Markdown

/**
 * The answer can quote comment text, so raw HTML in it is shown as text, never rendered. Angular's sanitizer on the
 * `[innerHTML]` binding is the second line of defence.
 */
const markdown = new Marked({
   gfm: true,
   breaks: true,
   renderer: {
      html({ text }: Tokens.HTML | Tokens.Tag): string {
         return escapeHtml(text);
      },
      link({ href, title, tokens }: Tokens.Link): string {
         const label = this.parser.parseInline(tokens);
         if (!/^(https?:|mailto:|\/)/i.test(href)) return label;
         const external = !href.startsWith('/');
         const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
         const target = external ? ' target="_blank" rel="noopener noreferrer"' : '';
         return `<a href="${escapeHtml(href)}"${titleAttr}${target}>${label}</a>`;
      },
      image({ text }: Tokens.Image): string {
         // No remote images from model output: they would load third-party content (and track the viewer).
         return escapeHtml(text);
      },
      table(token: Tokens.Table): string {
         // Wide tables scroll inside their own box instead of widening the page on phones.
         const header = token.header.map((cell) => this.tablecell(cell)).join('');
         const body = token.rows
            .map((row) => `<tr>${row.map((cell) => this.tablecell(cell)).join('')}</tr>`)
            .join('');
         return `<div class="md-table"><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`;
      },
   },
});

export function renderMarkdown(text: string): string {
   return markdown.parse(text, { async: false });
}

/**
 * Splits Markdown into blocks that render the same on their own: at blank lines outside code fences, where the next
 * line starts a new block (not an indented continuation). A block only ends once the line after it has arrived, so
 * while an answer streams every block but the last one is final, and keeps its rendered HTML.
 */
export function markdownBlocks(text: string): string[] {
   const blocks: string[] = [];
   let start = 0;
   let offset = 0;
   let fence: { char: string; length: number } | null = null;
   let blank = false;
   for (const line of text.split('\n')) {
      const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (blank && fence === null && offset > start && /^\S/.test(line)) {
         blocks.push(text.slice(start, offset));
         start = offset;
      }
      if (marker) {
         const run = marker[1];
         if (fence === null) fence = { char: run[0], length: run.length };
         else if (run[0] === fence.char && run.length >= fence.length) fence = null;
      }
      blank = line.trim() === '';
      offset += line.length + 1;
   }
   blocks.push(text.slice(start));
   return blocks;
}

function escapeHtml(value: string): string {
   return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
}

// #endregion Markdown

// #region Persistence

const STORAGE_KEY = 'spect-chat';
/** Older messages are dropped from storage (they carry whole comments, which add up). */
const STORED_MESSAGES = 40;

export function loadChat(): StoredChat | null {
   try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredChat;
      if (parsed?.version !== 1 || !Array.isArray(parsed.messages)) return null;
      // An answer that was still streaming when the page closed is gone on the server too.
      const messages = parsed.messages.map((m): ChatMessage => {
         if (m.role !== 'assistant') return m;
         // Messages saved before a block existed lack its list. The old `media` block is dropped: it was
         // replaced by `userImages`, which the UI loads itself.
         const { media: _dropped, ...rest } = m as typeof m & { media?: unknown };
         const filled = {
            ...rest,
            userImages: rest.userImages ?? [],
            cadreSheets: rest.cadreSheets ?? [],
            wordClouds: rest.wordClouds ?? [],
            slidingWordClouds: rest.slidingWordClouds ?? [],
            heatmaps: rest.heatmaps ?? [],
            maps: rest.maps ?? [],
            mapComments: rest.mapComments ?? [],
            commentSearches: (rest.commentSearches ?? []).map(migrateCommentSearch),
            regoringSearches: rest.regoringSearches ?? [],
            forumActivities: rest.forumActivities ?? [],
            backfillChoices: rest.backfillChoices ?? [],
            disqusBlockChoices: rest.disqusBlockChoices ?? [],
            userChoices: rest.userChoices ?? [],
            userActions: rest.userActions ?? [],
            userVotes: rest.userVotes ?? [],
            userVotesReceived: rest.userVotesReceived ?? [],
            userVoteBalances: rest.userVoteBalances ?? [],
            lastActiveUsers: rest.lastActiveUsers ?? [],
            lastActiveThreads: rest.lastActiveThreads ?? [],
            forumActions: rest.forumActions ?? [],
         };
         // Back from storage: its source blocks wait for a manual load instead of fetching everything again.
         const restored = { ...filled, restored: true };
         return restored.state === 'streaming' ? { ...restored, state: 'cancelled' } : restored;
      });
      return {
         version: 1,
         conversationId: parsed.conversationId ?? null,
         summary: parsed.summary ?? null,
         messages,
      };
   } catch {
      return null;
   }
}

type LegacyCommentSearch = Partial<ChatCommentSearch> & { contains?: 'AND' | 'OR'; texts?: string[] };

/** Blocks saved before the text query object had `texts` and `contains`; they become the same simple query. */
function migrateCommentSearch(search: LegacyCommentSearch): ChatCommentSearch {
   const { contains, texts, ...rest } = search;
   return {
      query:
         rest.query !== undefined ? rest.query : simpleQuery(texts ?? [], contains === 'OR' ? 'OR' : 'AND'),
      userIds: rest.userIds ?? [],
      forumIds: rest.forumIds ?? [],
      limit: rest.limit ?? 0,
   };
}

export function saveChat(
   conversationId: string | null,
   summary: string | null,
   messages: readonly ChatMessage[],
): void {
   try {
      if (messages.length === 0) {
         localStorage.removeItem(STORAGE_KEY);
         return;
      }
      const stored: StoredChat = {
         version: 1,
         conversationId,
         summary,
         messages: messages.slice(-STORED_MESSAGES),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
   } catch {
      // Private mode or a full quota: the chat still works, it just will not survive a reload.
   }
}

// #endregion Persistence

// #region Conversations

/** The blocks of an answer as a message keeps them; missing lists (older servers) become empty. */
export function responseFields(r: ChatResponse): Partial<ChatAssistantMessage> {
   return {
      text: r.text ?? '',
      users: r.users ?? [],
      comments: r.comments ?? [],
      threads: r.threads ?? [],
      userImages: r.userImages ?? [],
      cadreSheets: r.cadreSheets ?? [],
      wordClouds: r.wordClouds ?? [],
      slidingWordClouds: r.slidingWordClouds ?? [],
      heatmaps: r.heatmaps ?? [],
      maps: r.maps ?? [],
      mapComments: r.mapComments ?? [],
      commentSearches: r.commentSearches ?? [],
      regoringSearches: r.regoringSearches ?? [],
      forumActivities: r.forumActivities ?? [],
      backfillChoices: r.backfillChoices ?? [],
      disqusBlockChoices: r.disqusBlockChoices ?? [],
      userChoices: r.userChoices ?? [],
      userActions: r.userActions ?? [],
      userVotes: r.userVotes ?? [],
      userVotesReceived: r.userVotesReceived ?? [],
      userVoteBalances: r.userVoteBalances ?? [],
      lastActiveUsers: r.lastActiveUsers ?? [],
      lastActiveThreads: r.lastActiveThreads ?? [],
      forumActions: r.forumActions ?? [],
      stopReason: r.stopReason ?? null,
   };
}

/** An answer that has not started yet, to fill in as it streams. */
export function emptyAnswer(id: string, question: string, now: number): ChatAssistantMessage {
   return {
      id,
      role: 'assistant',
      state: 'streaming',
      text: '',
      tools: [],
      users: [],
      comments: [],
      threads: [],
      userImages: [],
      cadreSheets: [],
      wordClouds: [],
      slidingWordClouds: [],
      heatmaps: [],
      maps: [],
      mapComments: [],
      commentSearches: [],
      regoringSearches: [],
      forumActivities: [],
      backfillChoices: [],
      disqusBlockChoices: [],
      userChoices: [],
      userActions: [],
      userVotes: [],
      userVotesReceived: [],
      userVoteBalances: [],
      lastActiveUsers: [],
      lastActiveThreads: [],
      forumActions: [],
      stopReason: null,
      error: null,
      question,
      startedAt: now,
      finishedAt: null,
   };
}

/**
 * A stored conversation as chat messages. The server keeps neither the tool runs nor when an answer ended, so the
 * answers have no steps and show the time of their question.
 */
export function conversationMessages(conversation: ChatConversation): ChatMessage[] {
   return [...conversation.turns]
      .sort((a, b) => a.index - b.index)
      .flatMap((turn): ChatMessage[] => {
         const id = `${conversation.conversation.id}-${turn.index}`;
         const asked = Date.parse(turn.createdAt) || Date.now();
         const answer: ChatAssistantMessage = {
            ...emptyAnswer(`${id}-a`, turn.message, asked),
            ...responseFields(turn.response),
            state: 'done',
            finishedAt: asked,
            // Opened from the history: its source blocks wait for a manual load.
            restored: true,
         };
         return [{ id: `${id}-q`, role: 'user', text: turn.message, sentAt: asked }, answer];
      });
}

export type ChatConversationGroup = {
   label: string;
   items: ChatConversationSummary[];
};

const monthFormat = new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'long' });

/** Conversations under "Ma", "Tegnap", "Előző 7 nap", "Előző 30 nap", then by month; the list is newest first. */
export function groupConversations(
   list: readonly ChatConversationSummary[],
   now = new Date(),
): ChatConversationGroup[] {
   const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
   const day = 86_400_000;
   const groups: ChatConversationGroup[] = [];
   for (const item of list) {
      const at = new Date(item.lastUsedAt);
      const time = at.getTime();
      const label =
         time >= today
            ? 'Ma'
            : time >= today - day
              ? 'Tegnap'
              : time >= today - 7 * day
                ? 'Előző 7 nap'
                : time >= today - 30 * day
                  ? 'Előző 30 nap'
                  : capitalize(monthFormat.format(at));
      const last = groups.at(-1);
      if (last?.label === label) last.items.push(item);
      else groups.push({ label, items: [item] });
   }
   return groups;
}

function capitalize(text: string): string {
   return text.charAt(0).toUpperCase() + text.slice(1);
}

// #endregion Conversations

// #region Collapsed sources

/**
 * Which source parts the user folded, kept in this browser only, per conversation, apart from the chat itself: the
 * chat's own entry carries whole comments and can run out of quota, and a conversation opened again from the server
 * has no folds. The server does not know the answers' message IDs, so an answer is identified by a hash of its
 * question and text, which a reloaded conversation gives back the same.
 */
const COLLAPSED_KEY = 'spect-chat-collapsed';
/** Conversations whose folds are kept; the least recently changed are dropped first. */
const COLLAPSED_CONVERSATIONS = 300;

type CollapsedStore = Record<string, Record<string, string[]>>;

function readCollapsed(): CollapsedStore {
   try {
      const parsed = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '{}') as CollapsedStore | null;
      return parsed && typeof parsed === 'object' ? parsed : {};
   } catch {
      return {};
   }
}

function writeCollapsed(store: CollapsedStore): void {
   try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify(store));
   } catch {
      // Private mode or a full quota: the folds just will not be remembered.
   }
}

function answerKey(message: Pick<ChatAssistantMessage, 'question' | 'text'>): string {
   // FNV-1a over the question and the answer: short, stable, and enough to tell a conversation's answers apart.
   const text = `${message.question}\n${message.text}`;
   let hash = 0x811c9dc5;
   for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
   }
   return `${(hash >>> 0).toString(36)}-${text.length.toString(36)}`;
}

/** The stored folds of a conversation's answers, set on its messages. */
export function withCollapsed(conversationId: string | null, messages: ChatMessage[]): ChatMessage[] {
   const folds = conversationId ? readCollapsed()[conversationId] : undefined;
   if (!folds) return messages;
   return messages.map((m) => {
      if (m.role !== 'assistant') return m;
      const collapsed = folds[answerKey(m)];
      return collapsed ? { ...m, collapsed } : m;
   });
}

export function saveCollapsed(
   conversationId: string,
   message: Pick<ChatAssistantMessage, 'question' | 'text'>,
   collapsed: string[],
): void {
   const store = readCollapsed();
   // An empty list is kept too: it overrides older folds still saved with the message.
   const folds = { ...store[conversationId], [answerKey(message)]: collapsed };
   // Re-inserted last, so the least recently changed conversations come first when trimming.
   delete store[conversationId];
   store[conversationId] = folds;
   const ids = Object.keys(store);
   for (const id of ids.slice(0, Math.max(0, ids.length - COLLAPSED_CONVERSATIONS))) delete store[id];
   writeCollapsed(store);
}

export function forgetCollapsed(conversationId: string): void {
   const store = readCollapsed();
   if (!(conversationId in store)) return;
   delete store[conversationId];
   writeCollapsed(store);
}

// #endregion Collapsed sources
