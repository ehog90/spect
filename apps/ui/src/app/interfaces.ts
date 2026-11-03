export interface ITheme {
   chartMain: string;
   chartLegendBg: string;
   chartLegendFg: string;
   foregroundColor: string;
   backgroundColor: string;
   name: 'dark-style' | 'light-style';
}

export interface IComment {
   forumId: string;
   threadBody: ICommentThread;
   unsavedMedia: ILegacyMedia[];
   images: IMedia[] | null;
   commentBody: ICommentBody;
   votesData: IVoteData;
}

export interface IVoteData {
   upvotes: string[];
   downvotes: string[];
}

export interface ICommentSearchQuery {
   userIds: string[];
   texts: string[];
}

export interface IVote {
   forumId: string;
   commentId: string;
   voteId: string;
   threadId: string;
   vote: number;
   votePrev: number;
   recipientUserId: string;
   voterUserId: string;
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
      raw: string;
      formatted: string;
      hash: string;
   };
   time: Date;
}
export interface IForumStat {
   time: string;
   entries: { [key: string]: number };
}

export interface ICommentWithPastes {
   originalComment: IComment;
   similarComments: ISavedCommentWithSimilarity[];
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
   registrationId: string;
   lastSeen?: Date;
   properties: IFirebaseSettings;
}

export interface IFirebaseSettings {
   notifyRegoring: boolean;
}

export interface IMediaByForum {
   forum: string;
   savedMediae: IMedia[];
}

export interface IMedia {
   resolvedUrl: string;
   isAnimated: boolean;
   name: string;
   lastTime: Date | string;
   authorId: string;
   size: number;
   commentsCount: number;
   lastForum: string;
   lastUserId: string;
   lastUserName: string;
   version?: number;
   path?: string;
}

export interface ISelectableMedia {
   media: IMedia;
   selected: boolean;
}

export interface IRecentUserActivityUserEntry {
   userId: string;
   lastTime: Date | string;
   count: number;
}

export interface IRecentUserActivity {
   forumId: string;
   activity: IRecentUserActivityUserEntry[];
}

export interface IUserActivity {
   userId: string;
   ianaTimeZoneId: string;
   allComments: number;
   dailyActivity: IUserDailyActivity[];
   maxCommentCount: number;
   activeForums: [
      {
         forumId: string;
         commentsCount: number;
      },
   ];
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

export interface IWatchedForum {
   disqusID: string;
   name?: string;
   deactivated?: boolean;
   visualData: IVisualData;
}

export interface IVisualData {
   backgroundColor: string;
   foregroundColor: string;
   icon?: string;
}

export interface IUserBenchmark {
   at: Date | string;
   reputation?: number;
   label?: string;
   likes?: number;
   posts?: number;
}

export interface IUserName {
   displayName: string;
   userName: string;
}

export interface IUserNameWithId extends IUserName {
   userId: string;
   customName: string | null;
}

// TODO: Extend this.

export interface IActivityByForum {
   count: number;
   lastActivity: Date | string;
   userName: string;
   displayName: string;
}

export interface IUser {
   activityByForum: { [key: string]: IActivityByForum[] };
   benchmarkHistory: IUserBenchmark[];
   hourlyStatistics: IUserActivity;
   userId: string;
   blocked: boolean;
   lastKnownNames: IUserName;
   label: null | string;
   customName: null | string;
   about: null | string;
   joinDate: Date | string;
   lastSeen: Date | string;
   status: 'DELETED' | 'ALIVE';
   updated: Date | string;
   benchmark: IUserBenchmark;
   flagbot: boolean | null;
}

export interface ITextToSearch {
   text: string;
}

export interface IUserForumActivity {
   userId: string;
   mostCommonForums: string[];
}

export interface IEssentialData {
   regorTokens: IMentionToken[];
   regorDoxTokens: IMentionToken[];
   regorExcludedTokens: string[];
   regorAllTokens: IMentionToken[];
   watchedForums: IWatchedForum[];
   userNameCacheUpdating: boolean;
}

export interface IMentionToken {
   token: string;
   tokenKind: 'CONTAINS' | 'WORD';
}

export interface IThread {
   cleanTitle: string;
   created: Date;
   forumId: string;
   link: string;
   signedLink: string;
   slug: string;
   threadId: string;
   title: string;
   commentCount: number;
   message: string;
}

/** One 10-minute activity bucket of a thread, as returned by `GET /api/threads/{id}/stats`. */
export interface IThreadStatPoint {
   /** ISO-8601 UTC start of the 10-minute window. */
   bucket: string;
   comments: number;
   /** Votes cast (up or down), bucketed by ingestion time. */
   votes: number;
   /** Downvotes only (a subset of `votes`); absent until the backend reports it. */
   downvotes?: number;
}

/** Absolute time window a histogram should cover (inclusive start, exclusive end). */
export interface IActivityRange {
   start: Date;
   end: Date;
}

export interface ICommentChronology {
   comment: IComment;
   children: ICommentChronology[];
   level: number;
}

export interface IChronologyView {
   thread: IThread;
   chronology: ICommentChronology[];
}

export interface ILiveCommentEvent {
   type: EventType;
   event: IComment | IVote;
}

export interface IVotesForComment {
   commentDisqusId: string;
   userDisqusId: string;
   votes: { [key: string]: IVoteEntry };
}
export interface IVoteEntry {
   time: string | Date;
   vote: number;
}
export type ITickEvent = {
   readonly eventType: 'COMMENT' | 'TYPING' | 'VOTE' | 'MEDIA';
   readonly voteDirection?: number | null;
   readonly commentId?: string | null;
   readonly threadId?: string | null;
   readonly mediaPath?: string;
   readonly sourceUrl?: string;
};

/** Payload of the `live_threads` Socket.IO event: threads that currently have a Disqus live stream. */
export interface LiveThreadsMessage {
   threads: { threadId: string; forumId: string }[];
   added: string[];
   removed: string[];
   updatedAt: string;
}

export interface IHighchartsForumData {
   key: string;
   color: string;
   data: [number, number][];
   name: string;
   visible?: boolean;
}

export interface IForumAndCount {
   forumId: string;
   count: number;
}

export interface IBackfillResult {
   backfilled: IForumAndCount[];
   startTime: string | Date;
   endTime: string | Date;
}

export interface IUserVoteSummary {
   userId: string;
   daysBack: number;
   receivedUpvotes: number;
   receivedDownvotes: number;
   givenUpvotes: number;
   givenDownvotes: number;
   receivedUpvotesByUser: Record<string, number>;
   receivedDownvotesByUser: Record<string, number>;
   givenUpvotesByUser: Record<string, number>;
   givenDownvotesByUser: Record<string, number>;
}

export interface IForumVoteRelations {
   forumId: string;
   daysBack: number;
   totalUpvotes: number;
   totalDownvotes: number;
   totalReplies: number;
   // voterId → { authorId → count }
   upvotesByVoter: Record<string, Record<string, number>>;
   downvotesByVoter: Record<string, Record<string, number>>;
   // replierId → { parentAuthorId → count }
   repliesByReplier: Record<string, Record<string, number>>;
}

// --- Vote/comment timeline (replay endpoint) -----------------------------
// GET /api/votes/timeline — votes + comments from a trailing window, merged
// into one stream ascending by `time`. Type-specific fields are present but
// null when not applicable, so the union discriminates on `type`.
export type TimelineEventType = 'vote' | 'comment' | 'reply';

interface ITimelineEventCommon {
   /** UTC ISO timestamp (vote = ingestion time, comment = Disqus post time). */
   time: string;
   forumId: string;
   threadId: string | null;
   commentId: string | null;
}

export interface ITimelineVoteEvent extends ITimelineEventCommon {
   type: 'vote';
   voterUserId: string;
   /** The voted comment's author. */
   recipientUserId: string;
   /** 1 = up, -1 = down. */
   vote: number;
   authorUserId: null;
   authorDisplayName: null;
   parentCommentId: null;
}

export interface ITimelineCommentEvent extends ITimelineEventCommon {
   type: 'comment';
   authorUserId: string;
   authorDisplayName: string | null;
   voterUserId: null;
   recipientUserId: null;
   vote: null;
   parentCommentId: null;
}

export interface ITimelineReplyEvent extends ITimelineEventCommon {
   type: 'reply';
   /** The replier. */
   authorUserId: string;
   authorDisplayName: string | null;
   /** Parent comment's author; null when the parent predates the window. */
   recipientUserId: string | null;
   parentCommentId: string;
   voterUserId: null;
   vote: null;
}

export type ITimelineEvent = ITimelineVoteEvent | ITimelineCommentEvent | ITimelineReplyEvent;

export interface IVotesTimeline {
   /** The scoped forum, or null when all forums are merged. */
   forumId: string | null;
   from: string;
   to: string;
   totalVotes: number;
   totalComments: number;
   totalReplies: number;
   /** Ascending by `time`. */
   events: ITimelineEvent[];
}

export interface ITheme {
   chartMain: string;
   chartLegendBg: string;
   chartLegendFg: string;
   foregroundColor: string;
   backgroundColor: string;
   name: 'dark-style' | 'light-style';
}

export interface IComment {
   forumId: string;
   threadBody: ICommentThread;
   unsavedMedia: ILegacyMedia[];
   images: IMedia[] | null;
   commentBody: ICommentBody;
   votesData: IVoteData;
}

export interface IVoteData {
   upvotes: string[];
   downvotes: string[];
}

export interface ICommentSearchQuery {
   userIds: string[];
   texts: string[];
}

export interface IVote {
   forumId: string;
   commentId: string;
   voteId: string;
   threadId: string;
   vote: number;
   votePrev: number;
   recipientUserId: string;
   voterUserId: string;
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
      raw: string;
      formatted: string;
      hash: string;
   };
   time: Date;
}
export interface IForumStat {
   time: string;
   entries: { [key: string]: number };
}

export interface ICommentWithPastes {
   originalComment: IComment;
   similarComments: ISavedCommentWithSimilarity[];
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
   registrationId: string;
   lastSeen?: Date;
   properties: IFirebaseSettings;
}

export interface IFirebaseSettings {
   notifyRegoring: boolean;
}

export interface IMediaByForum {
   forum: string;
   savedMediae: IMedia[];
}

export interface IMedia {
   resolvedUrl: string;
   isAnimated: boolean;
   name: string;
   lastTime: Date | string;
   authorId: string;
   size: number;
   commentsCount: number;
   lastForum: string;
   lastUserId: string;
   lastUserName: string;
   version?: number;
   path?: string;
}

export interface ISelectableMedia {
   media: IMedia;
   selected: boolean;
}

export interface IRecentUserActivityUserEntry {
   userId: string;
   lastTime: Date | string;
   count: number;
}

export interface IRecentUserActivity {
   forumId: string;
   activity: IRecentUserActivityUserEntry[];
}

export interface IUserActivity {
   userId: string;
   ianaTimeZoneId: string;
   allComments: number;
   dailyActivity: IUserDailyActivity[];
   maxCommentCount: number;
   activeForums: [
      {
         forumId: string;
         commentsCount: number;
      },
   ];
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

export interface IWatchedForum {
   disqusID: string;
   name?: string;
   deactivated?: boolean;
   visualData: IVisualData;
}

export interface IVisualData {
   backgroundColor: string;
   foregroundColor: string;
   icon?: string;
}

export interface IUserBenchmark {
   at: Date | string;
   reputation?: number;
   label?: string;
   likes?: number;
   posts?: number;
}

export interface IUserName {
   displayName: string;
   userName: string;
}

export interface IUserNameWithId extends IUserName {
   userId: string;
   customName: string | null;
}

// TODO: Extend this.

export interface IActivityByForum {
   count: number;
   lastActivity: Date | string;
   userName: string;
   displayName: string;
}

export interface IUser {
   activityByForum: { [key: string]: IActivityByForum[] };
   benchmarkHistory: IUserBenchmark[];
   hourlyStatistics: IUserActivity;
   userId: string;
   blocked: boolean;
   lastKnownNames: IUserName;
   label: null | string;
   customName: null | string;
   about: null | string;
   joinDate: Date | string;
   lastSeen: Date | string;
   status: 'DELETED' | 'ALIVE';
   updated: Date | string;
   benchmark: IUserBenchmark;
   flagbot: boolean | null;
}

export interface ITextToSearch {
   text: string;
}

export interface IUserForumActivity {
   userId: string;
   mostCommonForums: string[];
}

export interface IEssentialData {
   regorTokens: IMentionToken[];
   regorDoxTokens: IMentionToken[];
   regorExcludedTokens: string[];
   regorAllTokens: IMentionToken[];
   watchedForums: IWatchedForum[];
   userNameCacheUpdating: boolean;
}

export interface IMentionToken {
   token: string;
   tokenKind: 'CONTAINS' | 'WORD';
}

export interface IThread {
   cleanTitle: string;
   created: Date;
   forumId: string;
   link: string;
   signedLink: string;
   slug: string;
   threadId: string;
   title: string;
   commentCount: number;
   message: string;
}

export interface ICommentChronology {
   comment: IComment;
   children: ICommentChronology[];
   level: number;
}

export interface IChronologyView {
   thread: IThread;
   chronology: ICommentChronology[];
}

export type EventType = 'comment' | 'vote';

export interface ILiveCommentEvent {
   type: EventType;
   event: IComment | IVote;
}

export interface IVotesForComment {
   commentDisqusId: string;
   userDisqusId: string;
   votes: { [key: string]: IVoteEntry };
}
export interface IVoteEntry {
   time: string | Date;
   vote: number;
}

export interface IHighchartsForumData {
   key: string;
   color: string;
   data: [number, number][];
   name: string;
   visible?: boolean;
}

export interface IForumAndCount {
   forumId: string;
   count: number;
}

export interface IBackfillResult {
   backfilled: IForumAndCount[];
   startTime: string | Date;
   endTime: string | Date;
}
