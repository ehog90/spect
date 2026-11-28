import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type {
   ChatCommentSearch,
   ChatMessage,
   ChatToolRun,
   ChatToolStep,
   StoredChat,
} from '@app/types/chat.type';
import { simpleQuery } from '@helpers/comment-query.helper';
import { Marked, type Tokens } from 'marked';

// #region Tool progress

type ToolLabel = { label: string; icon: IconName };

const TOOL_GROUPS: [string[], ToolLabel][] = [
   [
      ['search_users', 'get_user_details', 'get_user_last_names'],
      { label: 'Felhasználók keresése', icon: 'users' },
   ],
   [
      [
         'get_user_comments',
         'get_last_comments',
         'get_comment_count',
         'search_comments',
         'build_comment_search',
      ],
      { label: 'Kommentek keresése', icon: 'magnifying-glass' },
   ],
   [
      ['get_comment_parents', 'get_comment_replies', 'get_comment_thread_context'],
      { label: 'A beszélgetés olvasása', icon: 'comments' },
   ],
   [['get_comment_images'], { label: 'Képek megnézése', icon: 'images' }],
   [['get_word_cloud'], { label: 'Szavak számlálása', icon: 'cloud' }],
   [
      [
         'get_last_threads',
         'get_threads_today',
         'search_threads',
         'get_forum_threads',
         'get_thread_comments',
         'get_thread_stats',
      ],
      { label: 'Thread-ek átnézése', icon: 'newspaper' },
   ],
   [['get_last_regorings', 'get_user_regorings'], { label: 'Regorozások keresése', icon: 'fire' }],
   [
      ['get_recent_user_activity', 'get_watched_forum', 'get_watched_forums'],
      { label: 'Aktivitás ellenőrzése', icon: 'chart-column' },
   ],
   [['format_date'], { label: 'Dátumok formázása', icon: 'calendar' }],
];

const TOOL_LABELS = new Map<string, ToolLabel>(
   TOOL_GROUPS.flatMap(([names, label]) => names.map((name) => [name, label] as const)),
);

/** The MCP server can get new tools at any time; those show a generic label. */
const FALLBACK_TOOL: ToolLabel = { label: 'Dolgozom rajta', icon: 'gears' };

export function toolLabel(name: string): ToolLabel {
   return TOOL_LABELS.get(name) ?? FALLBACK_TOOL;
}

/** Tool runs merged by label, in the order they first started. */
export function toolSteps(runs: readonly ChatToolRun[]): ChatToolStep[] {
   const steps = new Map<string, ChatToolStep & { running: number; failed: number }>();
   for (const run of runs) {
      const { label, icon } = toolLabel(run.name);
      let step = steps.get(label);
      if (!step) {
         step = { label, icon, status: 'done', count: 0, running: 0, failed: 0 };
         steps.set(label, step);
      }
      step.count++;
      if (run.status === 'started') step.running++;
      if (run.status === 'failed') step.failed++;
   }
   return [...steps.values()].map(({ running, failed, ...step }) => ({
      ...step,
      // A failed tool does not fail the answer (Claude sees the error and carries on), so it only counts as failed
      // when nothing else in the step worked.
      status: running > 0 ? 'running' : failed === step.count ? 'failed' : 'done',
   }));
}

// #endregion Tool progress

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
            commentSearches: (rest.commentSearches ?? []).map(migrateCommentSearch),
         };
         return filled.state === 'streaming' ? { ...filled, state: 'cancelled' } : filled;
      });
      return { version: 1, conversationId: parsed.conversationId ?? null, messages };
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

export function saveChat(conversationId: string | null, messages: readonly ChatMessage[]): void {
   try {
      if (messages.length === 0) {
         localStorage.removeItem(STORAGE_KEY);
         return;
      }
      const stored: StoredChat = { version: 1, conversationId, messages: messages.slice(-STORED_MESSAGES) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
   } catch {
      // Private mode or a full quota: the chat still works, it just will not survive a reload.
   }
}

// #endregion Persistence
