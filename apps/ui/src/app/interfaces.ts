import {s} from '@angular/core/src/render3';

export enum EntityType {
  USER = 'USER',
  FORUM = 'FORUM',
}

export interface IComment {
  forumId: string;
  threadBody: ICommentThread;
  unsavedMedia: ILegacyMedia[];
  images: IMedia[] | null;
  commentBody: ICommentBody;
}

export interface ICommentThread {
  threadId: string;
  name: string;
  link: string;
  created: Date;
  slug: string;
}

export interface ILegacyMedia {
  disqusMediaType: string;
  id: string;
  providerName: string;
  resolvedUrl: string;
  thumbnailUrl: string;
  title: string;
}

export interface ISavedCommentWithSimilarity extends IComment {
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
  status: 'DELETED' | 'ALIVE';
  name: string;
  entityId: string;
  userMeta: IUserMeta;
}

export interface IUserMeta {
  reputation: number;
  reputationLabel: string;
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
  entries: { [key: string]: number };
}

export interface IForumStatEntry {
  commentsCount: number;
  forum: string;
}

export interface ICommentWithPastes {
  originalComment: IComment;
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
  forumData?: IWatchedForum;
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

export interface IMediaByForum {
  forum: string;
  savedMediae: IMedia[];
}

export interface IMedia {
  mediaInfo: ILegacyMedia;
  isAnimated: boolean;
  extension: string;
  name: string;
  lastTime: Date | string;
  author: IAuthor;
  lastForum: string;
  size: number;
  comments: IComment[];
}

export interface IBlockedUser {
  userId: string | null;
}

export interface IBlockedUserStatus {
  userId: string;
  isBlocked: boolean;
}

export interface IUserStatus {
  blockStatus: IBlockedUserStatus;
  userWatchInfo: IUserWatchInfo;
}

export interface ITrendingThread {
  commentCount: number;
  comments: IComment[] | null;
  threadAndForum: {
    forumId: string;
    threadBody: ICommentThread;
  };
}

export interface IRecentActiveEntry {
  userId: string;
  lastComment: Date | string;
  comments: IComment[] | null;
  lastKnownAs: IAuthor;
}

export interface IForumAndRecentActivity {
  forum: IWatchedForum;
  activity: IRecentActiveEntry[];
}

export interface IUserActivity {
  userId: string;
  ianaTimeZoneId: string;
  allComments: number;
  dailyActivity: IUserDailyActivity[];
  maxCommentCount: number;
  activeForums: [{
    forumId: string;
    commentsCount: number;
  }];
}

export interface IUserDailyActivity {
  date: string;
  dayOfWeek: number;
  hourlyComments: number[];
  hourlyCommentsByForum: {
    [key: string]: number;
  }[];
  allComments: number;
}

export interface IAssociatedProfiles {
  userId: string;
  associatedProfiles: string[];
}

export interface IWatchedForum {
  disqusID: string;
  name: string;
  visualData: IVisualData;
}

export interface IVisualData {
  backgroundColor: string;
  foregroundColor: string;
}
