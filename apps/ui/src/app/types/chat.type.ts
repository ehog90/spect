import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type { Comment, CommentTextQuery } from '@app/types/comment.type';
import type { Thread } from '@app/types/thread.type';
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
   /** A user's votes in a period; the UI loads them itself. Empty when the answer is not about votes. */
   userVotes: UserVotesBlock[];
   /** Votes a user's comments received in a period; the UI loads them itself. Empty when not asked for. */
   userVotesReceived: UserVotesReceivedBlock[];
   /** The votes a user gave and got in a period, side by side; the UI loads them itself. Empty when not asked for. */
   userVoteBalances: UserVoteBalanceBlock[];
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
   commentSearches: ChatCommentSearch[];
   regoringSearches: ChatCommentSearch[];
   forumActivities: ChatForumActivity[];
   backfillChoices: BackfillChoiceBlock[];
   disqusBlockChoices: DisqusBlockChoiceBlock[];
   userVotes: UserVotesBlock[];
   userVotesReceived: UserVotesReceivedBlock[];
   userVoteBalances: UserVoteBalanceBlock[];
   stopReason: ChatStopReason;
   /** Keys of the folded source parts (`all` is the whole list); absent in older messages. */
   collapsed?: string[];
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
