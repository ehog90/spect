import type { CommentTextQueryNode } from '@ehog90/spect-common';

import { jsonDateTimeOffset, RawJson } from '../../../common/utils/dotnet-json';
import type { SavedThread } from '../types/saved-thread';

/**
 * The blocks of a {@link ChatResponse}: what the client loads or shows itself. Property names and order are those of
 * the .NET records (camelCase), which the UI reads.
 */

/** A slash command: an MCP prompt and its arguments. */
export type ChatCommand = {
  prompt: string;
  arguments: Record<string, string> | null;
};

/** A user's last pictures, loaded by the client with `GET /api/media/by-user/{userId}`. */
export type UserImagesBlock = {
  userId: string;
  limit: number;
  imageKind: string;
  forumId: string | null;
};

/** The cadre sheet (káderlap) of a user, as on `/cadre-sheet/{userId}`. */
export type CadreSheetBlock = { userId: string };

/** A user's word cloud, with the parameters of `GET /api/comments/by-user/{userId}/word-cloud`. */
export type WordCloudBlock = {
  userId: string;
  days: number | null;
  hungarianStem: boolean;
};

/** A sliding-window word cloud (`GET /api/comments/by-user/{userId}/word-cloud/sliding`). */
export type SlidingWordCloudBlock = {
  userId: string;
  days: number | null;
  maxOffsetDays: number | null;
  hungarianStem: boolean;
};

/** An activity heatmap of a user or of a label; exactly one is set. */
export type HeatmapBlock = { userId: string | null; label: string | null };

/** A comment search the client runs (`GET /api/comments/search-v2-sse`). */
export type CommentSearchBlock = {
  query: CommentTextQueryNode | null;
  userIds: string[];
  forumIds: string[];
  limit: number;
};

/** A regoring search the client runs (`GET /api/comments/search-regorings-sse`), with the comment search's parameters. */
export type RegoringSearchBlock = CommentSearchBlock;

/** The activity graph of a forum (`GET /api/votes/forum-relations`). */
export type ForumActivityBlock = { forumId: string; days: number };

/** Which backfill to start; the client asks and sends the answer as the next message. */
export type BackfillChoiceBlock = { hours: number | null; options: string[] };

/** Which Disqus block type to apply; the client asks and sends the answer as the next message. */
export type DisqusBlockChoiceBlock = { userId: string; options: string[] };

/** One candidate of a {@link UserChoiceBlock}, hydrated from `GET /api/users/{userId}`. */
export type UserChoiceOption = {
  userId: string;
  displayName: string | null;
  username: string | null;
  reply: string;
  user: unknown;
};

/** Which user a name means, when several matched. */
export type UserChoiceBlock = { query: string; options: UserChoiceOption[] };

/** One action of a {@link UserActionsBlock}. */
export type UserAction = {
  id: string;
  group: string;
  label: string;
  message: string;
};

/** The answer to `/user`: the picked user and the actions for them. */
export type UserActionsBlock = {
  userId: string;
  name: string;
  user: unknown;
  actions: UserAction[];
};

/** What a user upvoted and/or downvoted in a window (`GET /api/votes/user-votes`). */
export type UserVotesBlock = VoteWindow & { limit: number };

/** The votes a user's comments got in a window (`GET /api/votes/user-votes-received`). */
export type UserVotesReceivedBlock = VoteWindow & { limit: number };

/** The votes a user gave and received in a window, side by side (`GET /api/votes/user-vote-balance`). */
export type UserVoteBalanceBlock = VoteWindow;

/** The window of a vote block; the dates are written as .NET `DateTimeOffset` values. */
export type VoteWindow = {
  userId: string;
  vote: string;
  from: DateTimeOffsetValue;
  to: DateTimeOffsetValue;
  lastHours: number | null;
};

/** The answer to `/last_active_users`. */
export type LastActiveUsersBlock = { forumId: string | null; count: number };

/** The answer to `/last_active_threads`. */
export type LastActiveThreadsBlock = {
  hours: number;
  count: number;
  search: string | null;
};

/** One action of a {@link ForumActionsBlock}. */
export type ForumAction = {
  id: string;
  group: string;
  label: string;
  message: string;
  command: ChatCommand | null;
};

/** The answer to `/forum`: the picked forum and the actions for it. */
export type ForumActionsBlock = {
  forumId: string;
  name: string;
  deactivated: boolean;
  forum: unknown;
  actions: ForumAction[];
};

/**
 * A map of the places the AI pipeline found in comments, which the client loads and draws: a thread's places
 * (`GET /api/threads/{threadId}/places`), a user's (`GET /api/comments/by-user/{userId}/places?limit=`), or the
 * forums' of a period (`GET /api/comments/places?hours=&limit=&forumIds=`), each with `minZoom`. Exactly one source is set, as the MCP
 * tool `build_places_map` normalised it.
 */
export type PlacesMapBlock = {
  threadId: string | null;
  userId: string | null;
  forumIds: string[];
  lastHours: number | null;
  limit: number | null;
  /** Only places at least this precise (`minZoom` of the endpoints); 0: every place. */
  minZoom: number;
};

export const MAX_USER_CHOICE_OPTIONS = 10;
export const BACKFILL_OPTIONS = ['comments', 'users'];
export const DISQUS_BLOCK_OPTIONS = ['SMALL', 'MEDIUM', 'LARGE', 'MEGA'];

/** A `DateTimeOffset` of a block: written as System.Text.Json writes it (unescaped). */
export class DateTimeOffsetValue extends RawJson {
  constructor(
    readonly value: Date,
    readonly offsetMinutes = 0,
  ) {
    super(`"${jsonDateTimeOffset(value, offsetMinutes)}"`);
  }
}

/**
 * The standard answer of the chat: Claude's text plus the users, comments and threads it refers to (users and comments
 * as the Spect API returned them, threads as `SavedThread`), and the blocks the client loads itself.
 */
export type ChatResponse = {
  conversationId: string;
  text: string;
  users: unknown[];
  comments: unknown[];
  threads: SavedThread[];
  userImages: UserImagesBlock[];
  cadreSheets: CadreSheetBlock[];
  wordClouds: WordCloudBlock[];
  slidingWordClouds: SlidingWordCloudBlock[];
  heatmaps: HeatmapBlock[];
  commentSearches: CommentSearchBlock[];
  regoringSearches: RegoringSearchBlock[];
  forumActivities: ForumActivityBlock[];
  backfillChoices: BackfillChoiceBlock[];
  disqusBlockChoices: DisqusBlockChoiceBlock[];
  userChoices: UserChoiceBlock[];
  userActions: UserActionsBlock[];
  userVotes: UserVotesBlock[];
  userVotesReceived: UserVotesReceivedBlock[];
  userVoteBalances: UserVoteBalanceBlock[];
  lastActiveUsers: LastActiveUsersBlock[];
  lastActiveThreads: LastActiveThreadsBlock[];
  forumActions: ForumActionsBlock[];
  placesMaps: PlacesMapBlock[];
  stopReason: string | null;
  summary: string | null;
};

/** A response with every list empty, in the property order of the .NET record. */
export const emptyResponse = (
  conversationId: string,
  text: string,
): ChatResponse => ({
  conversationId,
  text,
  users: [],
  comments: [],
  threads: [],
  userImages: [],
  cadreSheets: [],
  wordClouds: [],
  slidingWordClouds: [],
  heatmaps: [],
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
  placesMaps: [],
  stopReason: null,
  summary: null,
});

/** The server-sent events of a streamed answer: `conversation` first, `done` or `error` last. */
export const ChatEvents = {
  conversation: 'conversation',
  text: 'text',
  toolCall: 'tool',
  done: 'done',
  error: 'error',
} as const;

/** Sends one server-sent event to the client. */
export type EmitEvent = (eventName: string, payload: object) => Promise<void>;

/** A tool call Claude made. `status` is `started`, `succeeded` or `failed`. */
export const toolEvent = (
  id: string,
  name: string,
  status: 'started' | 'succeeded' | 'failed',
) => ({
  id,
  name,
  status,
});

/** The actions for a user. The messages name the user by ID, so Claude needs no search to do them. */
export const userActionsFor = (
  userId: string,
  name: string,
  disqusBlocked: boolean,
): UserAction[] => {
  const who = `a(z) „${name}” (${userId}) felhasználó`;
  const actions: UserAction[] = [
    {
      id: 'cadreSheet',
      group: 'profile',
      label: 'Káderlap',
      message: `Nyisd meg ${who} káderlapját.`,
    },
    {
      id: 'images',
      group: 'profile',
      label: 'Képek',
      message: `Mutasd ${who} képeit.`,
    },
    {
      id: 'heatmap',
      group: 'profile',
      label: 'Hőtérkép',
      message: `Mutasd ${who} hőtérképét.`,
    },
    {
      id: 'wordCloud1',
      group: 'profile',
      label: 'Szófelhő (1 nap)',
      message: `Mutasd ${who} 1 napos szófelhőjét.`,
    },
    {
      id: 'wordCloud7',
      group: 'profile',
      label: 'Szófelhő (7 nap)',
      message: `Mutasd ${who} 7 napos szófelhőjét.`,
    },
    {
      id: 'slidingWordCloud',
      group: 'profile',
      label: 'Csúszóablakos szófelhő',
      message: `Mutasd ${who} csúszóablakos szófelhőjét.`,
    },
    {
      id: 'lastComments',
      group: 'comments',
      label: 'Utolsó kommentek',
      message: `Mutasd ${who} utolsó kommentjeit.`,
    },
    {
      id: 'lastRegorings',
      group: 'comments',
      label: 'Utolsó regorozások',
      message: `Mutasd ${who} utolsó regorozásait.`,
    },
    {
      id: 'votesCast',
      group: 'votes',
      label: 'Leadott szavazatok (24 óra)',
      message: `Mit upvote-olt és downvote-olt ${who} az elmúlt 24 órában?`,
    },
    {
      id: 'votesReceived',
      group: 'votes',
      label: 'Kapott szavazatok (24 óra)',
      message: `Hány upvote-ot és downvote-ot kapott ${who} az elmúlt 24 órában, és kitől?`,
    },
    {
      id: 'voteBalance',
      group: 'votes',
      label: 'Szavazatmérleg (24 óra)',
      message: `Mutasd ${who} adott és kapott szavazatait az elmúlt 24 órában egymás mellett.`,
    },
    {
      id: 'disqusBlock',
      group: 'moderation',
      label: 'Disqus blokk',
      message: `Blokkold Disquson ${who}t.`,
    },
  ];
  if (disqusBlocked) {
    actions.push({
      id: 'liftDisqusBlock',
      group: 'moderation',
      label: 'Disqus blokk feloldása',
      message: `Oldd fel ${who} Disqus blokkját.`,
    });
  }
  return actions;
};

/** The actions for a forum. The messages name the forum by ID, so Claude needs no search to do them. */
export const forumActionsFor = (
  forumId: string,
  name: string,
): ForumAction[] => {
  const which = `a(z) „${name}” (${forumId}) fórum`;
  return [
    {
      id: 'activityGraph1',
      group: 'activity',
      label: 'Aktivitási gráf (1 nap)',
      message: `Rajzold ki ${which} aktivitási gráfját az elmúlt 1 napra.`,
      command: null,
    },
    {
      id: 'activityGraph7',
      group: 'activity',
      label: 'Aktivitási gráf (7 nap)',
      message: `Rajzold ki ${which} aktivitási gráfját az elmúlt 7 napra.`,
      command: null,
    },
    {
      id: 'lastActiveUsers',
      group: 'activity',
      label: 'Legutóbb aktív felhasználók',
      message: `/last_active_users ${forumId}`,
      command: { prompt: 'last_active_users', arguments: { forumId } },
    },
    {
      id: 'lastComments',
      group: 'comments',
      label: 'Utolsó kommentek',
      message: `Mutasd ${which} utolsó kommentjeit.`,
      command: null,
    },
    {
      id: 'lastRegorings',
      group: 'comments',
      label: 'Utolsó regorozások',
      message: `Mutasd ${which} utolsó regorozásait.`,
      command: null,
    },
    {
      id: 'newestThreads',
      group: 'threads',
      label: 'Legújabb szálak',
      message: `Mutasd ${which} legújabb szálait.`,
      command: null,
    },
  ];
};

/**
 * The reply message of a user choice candidate: `displayName / username`. A missing part falls back to the other one,
 * and to the user ID when both are missing, so the message always identifies one user.
 */
export const buildChoiceReply = (
  userId: string,
  displayName: string | null,
  username: string | null,
): string => {
  const display =
    displayName && displayName.trim().length > 0 ? displayName.trim() : null;
  const user = username && username.trim().length > 0 ? username.trim() : null;
  return `${display ?? user ?? userId} / ${user ?? userId}`;
};
