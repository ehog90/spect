import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type { ChatToolEvent, ChatToolRun, ChatToolStep } from '@app/types/chat.type';

/**
 * Everything about the `tool` events of a streamed chat answer in one place: the label of each tool, how events fold
 * into the runs of a message, and how the runs merge into the steps the UI shows.
 */

/** `regorfrog` is the frog drawing (a CSS mask), not a Font Awesome icon. */
type ToolLabel = { label: string; icon: IconName | 'regorfrog' };

/**
 * Tools with a progress label, grouped by label. Tools that never reach the UI (`show_results`, the word cloud,
 * comment and regoring list tools: their results arrive as blocks of the `done` event) are not listed.
 */
const TOOL_GROUPS: [string[], ToolLabel][] = [
   [['user'], { label: 'Felhasználó betöltése', icon: 'user' }],
   [['forum'], { label: 'Fórum betöltése', icon: 'landmark' }],
   [['search_users'], { label: 'Felhasználók keresése', icon: 'users' }],
   [['get_user_details'], { label: 'Felhasználó adatainak lekérése', icon: 'user' }],
   [['get_user_last_names'], { label: 'Korábbi nevek lekérése', icon: 'id-card' }],
   [['search_forums'], { label: 'Fórumok keresése', icon: 'landmark' }],
   [['get_watched_forums'], { label: 'Figyelt fórumok lekérése', icon: 'eye' }],
   [['get_watched_forum'], { label: 'Figyelt fórum lekérése', icon: 'eye' }],
   [['get_recent_user_activity'], { label: 'Aktivitás ellenőrzése', icon: 'chart-column' }],
   [['get_user_votes'], { label: 'Szavazatok összegyűjtése', icon: 'thumbs-up' }],
   [['get_user_votes_received'], { label: 'Kapott szavazatok összegyűjtése', icon: 'inbox' }],
   [['get_user_vote_balance'], { label: 'Szavazatmérleg készítése', icon: 'scale-balanced' }],
   [['get_comment_count'], { label: 'Kommentek számolása', icon: 'hashtag' }],
   [['get_comment_parents'], { label: 'Előzmény kommentek olvasása', icon: 'comments' }],
   [['get_comment_replies'], { label: 'Válaszok olvasása', icon: 'reply' }],
   [['get_comment_thread_context'], { label: 'A beszélgetés olvasása', icon: 'comments' }],
   [['get_comment_images'], { label: 'Képek megnézése', icon: 'images' }],
   [['get_last_threads'], { label: 'Legutóbbi thread-ek átnézése', icon: 'newspaper' }],
   [['get_threads_today'], { label: 'Mai thread-ek átnézése', icon: 'newspaper' }],
   [['search_threads'], { label: 'Thread-ek keresése', icon: 'magnifying-glass' }],
   [['get_forum_threads'], { label: 'A fórum thread-jeinek átnézése', icon: 'newspaper' }],
   [['get_forum_comments', 'get_forum_last_thread_comments'], { label: 'A fórum olvasása', icon: 'book-open' }],
   [['get_thread_comments'], { label: 'Thread kommentjeinek olvasása', icon: 'comments' }],
   [['get_thread_stats'], { label: 'Thread statisztika lekérése', icon: 'chart-column' }],
   [['build_comment_search'], { label: 'Kommentkeresés előkészítése', icon: 'magnifying-glass' }],
   [['build_regoring_search'], { label: 'Regorozás-keresés előkészítése', icon: 'regorfrog' }],
   [['start_comment_backfill'], { label: 'Komment backfill indítása', icon: 'rotate' }],
   [['start_user_backfill'], { label: 'Felhasználói backfill indítása', icon: 'rotate' }],
   [['set_disqus_block'], { label: 'Felhasználó blokkolása Disqus-on', icon: 'ban' }],
   [['lift_disqus_block'], { label: 'Disqus blokk levétele', icon: 'unlock' }],
   [['geocode_place'], { label: 'Hely keresése', icon: 'location-dot' }],
   [['locate_places'], { label: 'Háromszögelés', icon: 'draw-polygon' }],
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

/** Folds a `tool` event into the runs of a message: a new `id` is a new run, a known one updates its status. */
export function applyToolEvent(runs: readonly ChatToolRun[], event: ChatToolEvent): ChatToolRun[] {
   const run: ChatToolRun = { id: event.id, name: event.name, status: event.status };
   const index = runs.findIndex((r) => r.id === event.id);
   return index === -1 ? [...runs, run] : runs.map((r, i) => (i === index ? run : r));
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
