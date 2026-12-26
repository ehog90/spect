import type { WatchedForum } from '@app/types/forum.type';

export type CommentSearchQuery = {
   userIds: string[];
   texts: string[];
};

/** The part of a comment search that is worth saving. The result limit is a per-device preference and is not stored. */
export type SavedSearchQuery = {
   texts: string[];
   userIds: string[];
   forumIds: string[];
   op: 'AND' | 'OR';
};

export type SavedSearch = {
   id: string;
   name: string;
   query: SavedSearchQuery;
   createdAt: string;
   lastUsedAt: string | null;
   useCount: number;
};

export type SavedSearchDraft = {
   name: string;
   query: SavedSearchQuery;
};

export type TextToSearch = {
   text: string;
};

export type EssentialData = {
   regorTokens: MentionToken[];
   regorDoxTokens: MentionToken[];
   regorExcludedTokens: string[];
   regorAllTokens: MentionToken[];
   watchedForums: WatchedForum[];
   userNameCacheUpdating: boolean;
};

export type MentionToken = {
   token: string;
   tokenKind: 'CONTAINS' | 'WORD';
};

export type QueryBuilderOperator = 'and' | 'or';

/** A row of the compound search modal: `{ contains }`, or `{ not: { contains } }` when negated. */
export type QueryBuilderCondition = {
   kind: 'condition';
   id: number;
   negated: boolean;
   text: string;
};

/** A group of the compound search modal: `{ and | or: rows }`, wrapped in `{ not }` when negated. */
export type QueryBuilderGroup = {
   kind: 'group';
   id: number;
   negated: boolean;
   op: QueryBuilderOperator;
   rows: QueryBuilderRow[];
};

export type QueryBuilderRow = QueryBuilderCondition | QueryBuilderGroup;
