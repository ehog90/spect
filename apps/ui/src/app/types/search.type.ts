import { WatchedForum } from '@app/types/forum.type';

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
