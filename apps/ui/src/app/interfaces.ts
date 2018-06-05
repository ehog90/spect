export enum EntityType {
  USER = 'USER',
  FORUM = 'FORUM',
}

export interface ISavedComment {
  forumId: string;
  threadBody: ISavedCommentThread;
  media: IMedia[];
  commentBody: ICommentBody;
}

export interface ISavedCommentThread {
  threadId: string;
  name: string;
  link: string;
  created: Date;
  slug: string;
}

export interface IMedia {
  disqusMediaType: string;
  id: string;
  providerName: string;
  resolvedUrl: string;
  thumbnailUrl: string;
  title: string;
}

export interface ISavedCommentWithSimilarity extends ISavedComment {
  similarity: number;
}

export interface IAuthor {
  userName: string;
  displayName: string;
  userId: string;
}

export interface ICommentBody {
  disqusId: string;
  author: IAuthor;
  message: {
    raw: string,
    formatted: string,
    hash: string
  };
  time: Date;
}

export interface IWatchedEntity {
  type: 'USER' | 'FORUM';
  name: string;
  entityId: string;
}

export interface ITopListEntry {
  _id: string;
  nameIdPairs: INameIdPair[];
  lastNameIdPair: INameIdPair;
  allRegorings: number;
  forumIds: string[];
}

export interface INameIdPair {
  displayName: string;
  userName: string;
  lastSeen: Date;
}

export interface IWatchRuleAndStat {
  statistics: IForumStat[];
  watchRule: IWatchRule | null;
}

export interface IForumStat {
  time: string;
  forumStatEntries: IForumStatEntry[];
}

export interface IForumStatEntry {
  commentsCount: number;
  forum: string;
}

export interface ICommentWithPastes {
  originalComment: ISavedComment;
  similarComments: ISavedCommentWithSimilarity[];
}

export interface IWatchRule {
  name: string;
  slug?: string;
  saveComments: boolean;
  matchRules: string[];
  ignoreRules: string[];
}

export interface IFirebaseCheckingResult {
  exists: boolean;
  lastSeen: Date | null;
}

export interface IFirebaseCheckingResult {
  exists: boolean;
  lastSeen: Date | null;
}

export interface IFirebaseEntity {
  regId: string;
  lastSeen?: Date;
  props: IFirebaseSettings;
}

export interface IFirebaseSettings {
  notifRegoring: boolean;
  notifPastes: boolean;
}

export interface ICachedResult<T> {
  cacheTime: Date | string;
  result: T;
}

export interface IUserInfo {
  userId: string;
  lastSeen: Date | string;
  knownAs: IUserInfoKnownAs[];
}

export interface IUserInfoKnownAs {
  displayName: string;
  userName: string;
  lastSeen: Date | string;
  forums: IUserInfoForum[];
}

export interface IUserInfoForum {
  forumId: string;
  lastSeen: Date | string;
  commentsSaved: number;
}

export interface IUserSearch {
  userId: string;
  lastSeen: Date | string;
  lastDisplayName: string;
  lastUserName: string;
}

export interface IUserWatchInfo {
  watchedEntity: IWatchedEntity | null;
  userId: string;
}

export interface ISavedMediaByForum {
  forum: string;
  savedMediae: ISavedMedia[];
}

export interface ISavedMedia {
  mediaInfo: IMedia;
  isAnimated: boolean;
  extension: string;
  name: string;
  lastTime: Date | string;
  author: IAuthor;
  lastForum: string;
  size: number;
  comments: ISavedComment[];
}
