import type { IconName } from '@fortawesome/fontawesome-svg-core';
import type { Comment } from '@app/types/comment.type';
import type { Thread } from '@app/types/thread.type';
import type { User } from '@app/types/user.type';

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
   stopReason: ChatStopReason;
};

/**
 * Parameters of `GET /api/comments/search-v2-sse/{contains}`: a user's or a forum's last comments, a user's comments
 * in a forum, or the comments containing keywords. Every filter may be empty, but not all of them.
 */
export type ChatCommentSearch = {
   /** How the keywords combine. */
   contains: 'AND' | 'OR';
   /** Plain keywords; the endpoint matches regular expressions, so the UI escapes them. */
   texts: string[];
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

export type ChatToolStatus = 'started' | 'succeeded' | 'failed';

/** One event of the streamed answer. */
export type ChatEvent =
   | { type: 'conversation'; conversationId: string }
   | { type: 'tool'; id: string; name: string; status: ChatToolStatus }
   | { type: 'text'; delta: string }
   | { type: 'done'; response: ChatResponse };

/** One tool run of an answer, as far as the stream has told. */
export type ChatToolRun = {
   id: string;
   name: string;
   status: ChatToolStatus;
};

/** Tool runs that share a progress label, shown as one step. */
export type ChatToolStep = {
   label: string;
   icon: IconName;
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
   stopReason: ChatStopReason;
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
   messages: ChatMessage[];
};
