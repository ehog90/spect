import type { Signal, Type } from '@angular/core';
import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type { Comment, CommentTextQuery } from '@app/types/comment.type';
import type { Thread } from '@app/types/thread.type';
import type { WatchedForum } from '@app/types/forum.type';
import type { DisqusBlockType, User } from '@app/types/user.type';

/** Why an answer ended; `end_turn` is a normal, complete answer. Other values may come later. */
export type ChatStopReason = 'end_turn' | 'max_tokens' | 'refusal' | 'tool_use' | string | null;

/** A thread as the chat returns it: the usual `Thread` plus the time of its last comment. */
export type ChatThread = Thread & {
   lastPush: Date | string;
};

/** Body of `POST /api/chat` in JSON mode, and the payload of the `done` event. */
export type ChatResponse = {
   conversationId: string;
   /** The answer as Markdown. */
   text: string;
   /** Users the answer is about, most relevant first. */
   users: User[];
   /** Comments the answer is about, most relevant first. */
   comments: Comment[];
   /** Threads the answer is about, most relevant first. */
   threads: ChatThread[];
   /** A user's pictures that were asked for; the UI loads them itself. */
   userImages: ChatUserImages[];
   /** Users whose cadre sheet (káderlap) was asked for. */
   cadreSheets: ChatCadreSheet[];
   /** Users whose word cloud (szófelhő) was asked for; the UI loads the words itself. */
   wordClouds: ChatWordCloud[];
   /** Sliding-window word clouds asked for; the UI loads the words and the daily diffs itself. */
   slidingWordClouds: ChatSlidingWordCloud[];
   /** Activity heatmaps (hőtérkép) asked for; the UI loads the data itself. */
   heatmaps: ChatHeatmap[];
   /** At most one block. Empty array when there is no map; read old turns with `?? []`. */
   maps: MapBlock[];
   /**
    * At most one block: the ids of the comments that name the places of `maps`, in marker order, each once. The UI
    * loads them with `POST /api/comments/by-ids`. Older turns lack it: read `?? []`.
    */
   mapComments: MapComments[];
   /** Comment lists asked for (show, list); the UI streams the comments itself. */
   commentSearches: ChatCommentSearch[];
   /** Regoring lists asked for; the UI streams them itself, as for `commentSearches`. */
   regoringSearches: ChatCommentSearch[];
   /** Forum relation graphs asked for (`GET /api/votes/forum-relations`); drawn with the 3D mesh. */
   forumActivities: ChatForumActivity[];
   /** At most one block. Empty when there is nothing to choose. */
   backfillChoices: BackfillChoiceBlock[];
   /** At most one block. Empty when there is nothing to choose. */
   disqusBlockChoices: DisqusBlockChoiceBlock[];
   /** One block per ambiguous name. Empty array when every user was clear; never null. */
   userChoices: UserChoiceBlock[];
   /** The answer to `/user`: the picked user and what can be done with them. At most one block; never null. */
   userActions: UserActionsBlock[];
   /** A user's votes in a period; the UI loads them itself. Empty when the answer is not about votes. */
   userVotes: UserVotesBlock[];
   /** Votes a user's comments received in a period; the UI loads them itself. Empty when not asked for. */
   userVotesReceived: UserVotesReceivedBlock[];
   /** The votes a user gave and got in a period, side by side; the UI loads them itself. Empty when not asked for. */
   userVoteBalances: UserVoteBalanceBlock[];
   /** The answer to `/last_active_users`; the UI loads the list. At most one block; never null. */
   lastActiveUsers: LastActiveUsersBlock[];
   /** The answer to `/last_active_threads`; the UI loads the list. At most one block; never null. */
   lastActiveThreads: LastActiveThreadsBlock[];
   /** The answer to `/forum`: the picked forum and what can be done with it. At most one block; never null. */
   forumActions: ForumActionsBlock[];
   stopReason: ChatStopReason;
   /** Short title of the conversation, written from its first prompt; the same in every answer of it. */
   summary?: string | null;
};

/** A stored conversation as `GET /api/chat/conversations` lists it. */
export type ChatConversationSummary = {
   id: string;
   /** Null only while the first answer is running. */
   summary: string | null;
   /** ISO date. */
   createdAt: string;
   /** ISO date of the last question. */
   lastUsedAt: string;
   /** Questions asked so far. */
   turnCount: number;
   model: string | null;
};

/** One question of a stored conversation and the answer it got. */
export type ChatConversationTurn = {
   index: number;
   /** ISO date, when the question was asked. */
   createdAt: string;
   message: string;
   response: ChatResponse;
};

/** `GET /api/chat/conversations/{id}`: a stored conversation with its turns, oldest first. */
export type ChatConversation = {
   conversation: ChatConversationSummary;
   turns: ChatConversationTurn[];
};

/** The user has to choose how long to block a user on Disqus; the UI sends the choice back as the next message. */
export type DisqusBlockChoiceBlock = {
   /** Disqus user ID of the user to block. */
   userId: string;
   /** The types to offer, currently always all four, in this order. */
   options: DisqusBlockType[];
};

/**
 * A name matched several users and none was clearly meant; the UI offers the candidates and sends the pick back as the
 * next message. Hydrated: every option carries the full `User`.
 */
export type UserChoiceBlock = {
   /** The name as the user wrote it, in its dictionary form ("Jinks-et" → "Jinks"). For the question label. */
   query: string;
   /** The candidates, most likely first. At least one, at most 10. */
   options: UserChoiceOption[];
};

export type UserChoiceOption = {
   /** Disqus user ID. */
   userId: string;
   /** The most recent Disqus display name. `null` when unknown. */
   displayName: string | null;
   /** The Disqus username (unique on Disqus). `null` when unknown. */
   username: string | null;
   /** The message to send when this option is picked (`displayName / username`); sent as is. */
   reply: string;
   /** The user, the same object `GET /api/users/{userId}` returns. */
   user: User;
};

/** The answer to `/user`: the picked user (hydrated) and the actions offered on them. */
export type UserActionsBlock = {
   /** Disqus user ID. */
   userId: string;
   /** The name as the chat writes it: "customName (disqusName)", else "first other name (disqusName)", else disqusName. */
   name: string;
   /** The user, the same object `GET /api/users/{userId}` returns. `null` when the Spect API does not know them. */
   user: User | null;
   /** The actions, in display order, grouped by `group`. */
   actions: UserAction[];
};

export type UserActionGroup = 'profile' | 'comments' | 'votes' | 'moderation';

export type UserActionId =
   | 'cadreSheet'
   | 'images'
   | 'heatmap'
   | 'wordCloud1'
   | 'wordCloud7'
   | 'slidingWordCloud'
   | 'lastComments'
   | 'lastRegorings'
   | 'triangulation'
   | 'votesCast'
   | 'votesReceived'
   | 'voteBalance'
   | 'disqusBlock'
   | 'liftDisqusBlock';

export type UserAction = {
   id: UserActionId;
   group: UserActionGroup;
   /** Button label (Hungarian). */
   label: string;
   /** The message to send when the action is clicked; sent as is when the UI has no parameters for the action. */
   message: string;
};

/** One value of an action parameter: the chip, and its words in the message. */
export type ChatActionParamOption = {
   value: string;
   /** Chip label. */
   label: string;
   /** What goes into the message for this value; may be empty. */
   text: string;
};

/** A parameter the user picks before an action is sent (days, count, period…). */
export type ChatActionParam = {
   key: string;
   label: string;
   options: ChatActionParamOption[];
   /** The `value` preselected. */
   default: string;
};

/** What an action card is about, the way the server's action messages name it. */
export type ChatActionTarget = {
   /** "a(z) „Paulina (Pauli88)” (12345) felhasználó", "a(z) „Présház” (preshaz-1) fórum". */
   who: string;
   /** The plain name, for slash command messages. */
   name: string;
};

/** The parameters of an action, and the message (and command) built from the picked values. */
export type ChatActionForm = {
   /** Button label instead of the server's, when the server's names a fixed value ("(7 nap)"). */
   label?: string;
   params: ChatActionParam[];
   /** The message to send; `texts` holds the picked option's `text` by parameter key. */
   message: (target: ChatActionTarget, texts: Readonly<Record<string, string>>) => string;
   /** The command to send with it, from the action's own and the picked values (by key); without it, the action's. */
   command?: (command: ChatCommand | null, values: Readonly<Record<string, string>>) => ChatCommand | null;
};

/** An action of a card (`userActions`, `forumActions`), as the shared action card shows it. */
export type ChatCardAction = {
   id: string;
   group: string;
   label: string;
   message: string;
   command?: ChatCommand | null;
};

/** A group of an action card: its heading, and `danger` for the moderation group. */
export type ChatActionGroupMeta = { key: string; title: string; icon: IconName; tone?: 'danger' };

/** The answer to `/forum`: the picked forum (hydrated) and the actions offered on it. */
export type ForumActionsBlock = {
   /** Disqus forum ID (short name), e.g. `preshaz-1`. */
   forumId: string;
   /** The forum's name; the ID when it has none. */
   name: string;
   /** True when the forum's ingestion is paused: it gets no new comments. */
   deactivated: boolean;
   /** The forum, the same object `GET /api/watched-forums/{disqusId}` returns. `null` when the Spect API does not know it. */
   forum: WatchedForum | null;
   /** The actions, in display order, grouped by `group`. */
   actions: ForumAction[];
};

export type ForumActionGroup = 'activity' | 'comments' | 'threads';

export type ForumActionId =
   | 'activityGraph1'
   | 'activityGraph7'
   | 'lastActiveUsers'
   | 'lastComments'
   | 'lastRegorings'
   | 'triangulation'
   | 'newestThreads';

export type ForumAction = {
   id: ForumActionId;
   group: ForumActionGroup;
   /** Button label (Hungarian). */
   label: string;
   /** The message to send when the action is clicked; sent as is. */
   message: string;
   /** Sent as the request's `command` together with `message`; `null` for a plain message. */
   command: ChatCommand | null;
};

/** A message to send as the next turn, with the slash command it carries, if any. */
export type ChatOutgoing = { message: string; command: ChatCommand | null };

/** A slash command sent with a message: an MCP prompt and its arguments, every value a string. */
export type ChatCommand = {
   prompt: string;
   arguments?: Record<string, string>;
};

/** `GET /api/chat/prompts`: the slash commands (the MCP server's prompts). */
export type ChatPrompt = {
   /** The command without the slash: `user`, `last_active_users`, `last_active_threads`. */
   name: string;
   title: string | null;
   /** English, from the MCP server. */
   description: string | null;
   arguments: ChatPromptArgument[];
};

export type ChatPromptArgument = {
   name: string;
   description: string | null;
   required: boolean;
};

/** `GET /api/chat/mentions/users`: a user matching a typed name, for the `@` menu. */
export type UserMention = {
   /** The MCP resource: `spect://users/{userId}`. */
   uri: string;
   userId: string;
   /** Main name: the custom name, else the first other name, else the Disqus name. */
   name: string;
   /** The name the user chose on Disqus. */
   disqusName: string | null;
   /** The Disqus username. */
   username: string | null;
   label: string | null;
};

/** `GET /api/chat/mentions/forums`: an active forum matching a typed name, for the `@` menu. */
export type ForumMention = {
   /** The MCP resource: `spect://forums/{forumId}`. */
   uri: string;
   forumId: string;
   name: string;
};

/** What an `@` mention picks: a user for `/user`, a forum for `/forum`. */
export type MentionKind = 'user' | 'forum';

/** The pick of an `@` mention, shown as a chip; `name` is what the chip and the sent message show. */
export type ChatMention = ({ kind: 'user' } & UserMention) | ({ kind: 'forum' } & ForumMention);

/** What the text before the composer's caret is: a command being typed, a mention being typed, or plain text. */
export type ComposerContext =
   { kind: 'command'; query: string } | { kind: 'mention'; query: string; start: number } | { kind: 'none' };

/** A piece of a menu entry's text; `match` is the part that was typed. */
export type HighlightPart = { text: string; match: boolean };

/** One entry of the composer's suggestion menu (a command or a user). */
export type ChatSuggestItem = {
   id: string;
   title: HighlightPart[];
   /** Shown before the title in a monospace pill (`/user`). */
   code: string | null;
   subtitle: string | null;
   icon: IconName | null;
   /** A Disqus username: the avatar is shown instead of the icon. */
   avatar: string | null;
   /** A forum ID: the forum's glyph is shown instead of the icon. */
   forum: string | null;
   badge: string | null;
};

/** What the suggestion menu shows besides (or instead of) its entries. */
export type ChatSuggestNote = { kind: 'loading' | 'hint' | 'empty' | 'error'; text: string };

export type BackfillKind = 'comments' | 'users';

/** The user has to choose which backfill to start; the UI sends the choice back as the next message. */
export type BackfillChoiceBlock = {
   /** The hours the user named (1-8760); `null` when none was named: ask for it as well. */
   hours: number | null;
   /** The kinds to offer, currently always both. */
   options: BackfillKind[];
};

/**
 * Parameters of `GET /api/comments/search-v2-sse`: a user's or a forum's last comments, a user's comments in a forum,
 * or the comments matching a text query. Every filter may be empty, but not all of them. A `regoringSearches` block
 * has the same shape, for `GET /api/comments/search-regorings-sse`.
 */
export type ChatCommentSearch = {
   /** The normalised text query, or `null` when only authors or forums are listed. */
   query: CommentTextQuery | null;
   userIds: string[];
   forumIds: string[];
   limit: number;
};

export type ChatCadreSheet = {
   userId: string;
};

/** A map the answer drew: 1-20 places, most relevant first. The UI draws it from the coordinates alone. */
export type MapBlock = {
   markers: MapMarker[];
};

export type MapComments = {
   commentIds: string[];
};

export type MapMarker = {
   /** Short name of the place as asked or written, for example "Bakács tér". */
   label: string;
   /** Latitude, -90 to 90. */
   lat: number;
   /** Longitude, -180 to 180. */
   lon: number;
   /** Full name from the geocoder; null when not given. */
   address: string | null;
   /** Disqus ID of the comment that mentions the place; null when the user asked about the place. */
   commentId: string | null;
   /**
    * Disqus ID of the author of that comment; null with `commentId` for a direct question. Turns stored before this
    * field existed lack it: read it with `?? null`.
    */
   userId?: string | null;
   /**
    * True when the marker only approximates a vague area or direction ("Szaharától délre"), shown by the nearest
    * named region. Stored turns lack it: read `approximate ?? false`.
    */
   approximate?: boolean;
   /** Suggested zoom (3 country … 18 street); null: choose from the markers. */
   zoom: number | null;
};

/** A heatmap of one user, or the aggregate of every user with a label: exactly one of the two is set. */
export type ChatHeatmap = {
   userId: string | null;
   label: string | null;
};

/** Parameters of `GET /api/votes/forum-relations`. */
export type ChatForumActivity = {
   forumId: string;
   days: number;
};

/** Parameters of `GET /api/media/by-user/{userId}`. */
export type ChatUserImages = {
   userId: string;
   /** 12 when no number was named. */
   limit: number;
   imageKind: 'ALL' | 'STATIC' | 'ANIMATED';
   /** Null for all forums. */
   forumId: string | null;
};

/** Parameters of `GET /api/comments/by-user/{userId}/word-cloud`. */
export type ChatWordCloud = {
   userId: string;
   /** Null when no period was named; the cadre sheet's window is used then. */
   days: number | null;
   hungarianStem: boolean;
};

/** Parameters of `GET /api/comments/by-user/{userId}/word-cloud/sliding`. */
export type ChatSlidingWordCloud = {
   userId: string;
   /** Window length in days; null when no period was named (the API's default, 5). */
   days: number | null;
   /** How far back the window may slide; null for the most the API allows (365 - days). */
   maxOffsetDays: number | null;
   hungarianStem: boolean;
};

/**
 * A user's votes in a period, as the chat hands them over: the parameters of `GET /api/votes/user-votes`. The chat
 * loads no data; the UI does.
 */
export type UserVotesBlock = {
   /** Disqus user ID of the voter. */
   userId: string;
   vote: 'all' | 'up' | 'down';
   /** Window start (inclusive), ISO 8601. Fixed when the answer was written. */
   from: string;
   /** Window end (exclusive), ISO 8601. */
   to: string;
   /** The hours the user asked for, for the label; `null` when a fixed period was given. */
   lastHours: number | null;
   /** How many voted comments to list (0-200, 50 by default). */
   limit: number;
};

/**
 * The votes a user's comments received in a period: the parameters of `GET /api/votes/user-votes-received`. The same
 * fields as `UserVotesBlock`; `userId` is the author.
 */
export type UserVotesReceivedBlock = UserVotesBlock;

/** The votes a user gave and got in a period: the parameters of `GET /api/votes/user-vote-balance`. No `limit`. */
export type UserVoteBalanceBlock = Omit<UserVotesBlock, 'limit'>;

export type ChatToolStatus = 'started' | 'succeeded' | 'failed';

/** The `tool` event: a tool Claude runs started, succeeded or failed. */
export type ChatToolEvent = {
   /** Identifies one tool call: `started` and `succeeded` / `failed` of the same call share it. */
   id: string;
   /** The tool Claude runs; `toolLabel` turns it into a progress label. */
   name: string;
   status: ChatToolStatus;
};

/** One event of the streamed answer. */
export type ChatEvent =
   | { type: 'conversation'; conversationId: string }
   | ({ type: 'tool' } & ChatToolEvent)
   | { type: 'text'; delta: string }
   | { type: 'done'; response: ChatResponse };

/** One tool run of an answer, as far as the stream has told. */
export type ChatToolRun = ChatToolEvent;

/** Tool runs that share a progress label, shown as one step. */
export type ChatToolStep = {
   label: string;
   /** A Font Awesome icon, or `regorfrog` for the frog drawing. */
   icon: IconName | 'regorfrog';
   status: 'running' | 'done' | 'failed';
   count: number;
};

export type ChatAnswerState = 'streaming' | 'done' | 'error' | 'cancelled';

export type ChatUserMessage = {
   id: string;
   role: 'user';
   text: string;
   sentAt: number;
};

export type ChatAssistantMessage = {
   id: string;
   role: 'assistant';
   state: ChatAnswerState;
   /** Markdown; grows while the answer streams. */
   text: string;
   tools: ChatToolRun[];
   users: User[];
   comments: Comment[];
   threads: ChatThread[];
   userImages: ChatUserImages[];
   cadreSheets: ChatCadreSheet[];
   wordClouds: ChatWordCloud[];
   slidingWordClouds: ChatSlidingWordCloud[];
   heatmaps: ChatHeatmap[];
   maps: MapBlock[];
   mapComments: MapComments[];
   commentSearches: ChatCommentSearch[];
   regoringSearches: ChatCommentSearch[];
   forumActivities: ChatForumActivity[];
   backfillChoices: BackfillChoiceBlock[];
   disqusBlockChoices: DisqusBlockChoiceBlock[];
   userChoices: UserChoiceBlock[];
   userActions: UserActionsBlock[];
   userVotes: UserVotesBlock[];
   userVotesReceived: UserVotesReceivedBlock[];
   userVoteBalances: UserVoteBalanceBlock[];
   /** The answer to `/last_active_users`; the UI loads the list. At most one block; never null. */
   lastActiveUsers: LastActiveUsersBlock[];
   /** The answer to `/last_active_threads`; the UI loads the list. At most one block; never null. */
   lastActiveThreads: LastActiveThreadsBlock[];
   /** The answer to `/forum`. At most one block; never null. */
   forumActions: ForumActionsBlock[];
   stopReason: ChatStopReason;
   /** The slash command the question was sent with, to send it the same way again after an error. */
   command?: ChatCommand | null;
   /**
    * View state of the source blocks: the keys of the folded ones (`all` is the whole list) and, as `full:{key}`,
    * the ones switched from the default condensed view to the full one. Absent in older messages.
    */
   collapsed?: string[];
   /**
    * Came back from this browser's storage or from the server's history rather than streaming in now: its source
    * blocks wait for a manual load instead of fetching their data again.
    */
   restored?: boolean;
   /** Shown when `state` is `error`. */
   error: string | null;
   /** The question this answers, to send it again after an error. */
   question: string;
   startedAt: number;
   finishedAt: number | null;
};

export type ChatMessage = ChatUserMessage | ChatAssistantMessage;

/** What survives a page reload: the conversation and its messages. */
export type StoredChat = {
   version: 1;
   conversationId: string | null;
   /** Title of the conversation; absent in chats saved before titles existed. */
   summary?: string | null;
   messages: ChatMessage[];
};

/** Parameters of `GET /api/users/recent-user-activity`. */
export type LastActiveUsersBlock = {
   /** Only this forum (Disqus forum ID). `null` = all watched forums. */
   forumId: string | null;
   /** Users per forum (1-200); sent as `limit`. */
   count: number;
};

/** Parameters of `GET /api/threads`. */
export type LastActiveThreadsBlock = {
   /** Look back this many hours from the time of loading (1-168). */
   hours: number;
   /** Threads to show (1-100); sent as `limit`. */
   count: number;
   /** Title / slug filter. `null` = no filter. */
   search: string | null;
};

/** A value a command's parameter can take, as a button in the composer's parameter bar. */
export type CommandParamOption = { value: string; label: string };

/**
 * A parameter of a slash command that the composer picks with buttons instead of typed `key=value` words. `forums`
 * offers "Mind" and the watched forums; an empty value is left out of the command.
 */
export type CommandParamSpec = {
   /** The MCP prompt argument. */
   name: string;
   label: string;
   icon: IconName;
   options: CommandParamOption[] | 'forums';
   /** The value picked at the start; the server's own default. */
   initial: string;
   /** Shown in the sent message: "48 óra", "20 szál". */
   describe: (value: string, label: string) => string;
};

/** A command with a parameter bar: its buttons, and the argument the typed text fills, if any. */
export type CommandParamsSpec = {
   params: CommandParamSpec[];
   /** The typed text goes into this argument (`search`); without it the text is ignored. */
   textArgument: string | null;
   placeholder: string;
};

// #region Source blocks

/** The answer's lists that are drawn as source blocks under "Források", each by its own component. */
export type ChatSourceField =
   | 'userVotes'
   | 'userVotesReceived'
   | 'userVoteBalances'
   | 'lastActiveUsers'
   | 'lastActiveThreads'
   | 'heatmaps'
   | 'maps'
   | 'wordClouds'
   | 'slidingWordClouds'
   | 'userImages'
   | 'commentSearches'
   | 'regoringSearches'
   | 'forumActivities';

/** How one answer field becomes blocks: the component, the key prefix of its view state, and its grid. */
export type ChatSourceBlockSpec = {
   field: ChatSourceField;
   /** Prefix of the blocks' keys (`votes` → `votes-0`, `votes-1`); stored with the message, so it must not change. */
   key: string;
   component: Type<unknown>;
   /** Blocks of the same grid that follow each other share a two-column grid on a wide answer. */
   grid?: string;
   /**
    * The block draws from what the answer carries and fetches nothing heavy (a map): a restored answer shows it at
    * once instead of waiting for "Betöltés". Blocks that load their data from the server leave this off.
    */
   selfContained?: boolean;
   /** Fixed inputs on top of `block` and `ctx`, such as the comment search's `kind`. */
   inputs?: Record<string, unknown>;
};

export type ChatSourceBlock = {
   key: string;
   component: Type<unknown>;
   /** `block`, `ctx` and the spec's own inputs, for `ngComponentOutlet`. */
   inputs: Record<string, unknown>;
};

/** Consecutive blocks, in a grid or one under the other. */
export type ChatSourceSection = {
   id: string;
   grid: boolean;
   blocks: ChatSourceBlock[];
};

/**
 * What a source block gets from the list it is in: its view state (folded, condensed, waiting for a manual load,
 * refreshed) and how to open a user. The state lives in the list, so it can be saved with the message.
 */
export type ChatBlockContext = {
   key: string;
   /** For `aria-controls`: unique across answers. */
   bodyId: string;
   open: Signal<boolean>;
   setOpen: (open: boolean) => void;
   /** The condensed view is shown (for blocks that have one); the default. */
   compact: Signal<boolean>;
   setCompact: (compact: boolean) => void;
   /** The block was open at some point, so its content may load; a block folded from the start loads nothing. */
   active: Signal<boolean>;
   /** A restored answer's block that has not been loaded by hand yet. */
   dormant: Signal<boolean>;
   wake: () => void;
   /** Bumped by "Frissítés"; 0 until the first refresh. */
   refreshTick: Signal<number>;
   refresh: () => void;
   /** The users the answer is about, for blocks that show a user next to something (a map marker's author). */
   users: Signal<User[]>;
   /** The comments the answer is about, for blocks that point at one (a map marker's comment). */
   comments: Signal<Comment[]>;
   /** The ids of the comments the answer's map points at (its `mapComments` block); empty for older answers. */
   mapCommentIds: Signal<string[]>;
   /** Opens the user's cadre sheet. */
   openUser: (userId: string) => void;
};

// #endregion Source blocks
