import { WatchedForum } from '@app/types/forum.type';

export type CommentSearchQuery = {
   userIds: string[];
   texts: string[];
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
