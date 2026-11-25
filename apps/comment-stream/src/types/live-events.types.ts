export type CommentThreadBody = {
   threadId: string;
   name: string;
   link: string;
   created: Date;
   slug: string;
};

export type CommentUnsavedMedia = {
   disqusMediaType: string;
   id: string;
   providerName: string;
   resolvedUrl: string;
   thumbnailUrl: string;
   title: string;
};

export type CommentImage = {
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
};

export type SavedMedia = CommentImage;

export type CommentAuthor = {
   userName: string;
   displayName: string;
   userId: string;
};

export type CommentMessage = {
   raw: string;
   formatted: string;
   hash: string;
};

export type CommentBody = {
   disqusId: string;
   author: CommentAuthor;
   message: CommentMessage;
   time: Date;
};

export type CommentVotesData = {
   upvotes: string[];
   downvotes: string[];
};

export type Comment = {
   forumId: string;
   threadBody: CommentThreadBody;
   unsavedMedia: CommentUnsavedMedia[];
   images: CommentImage[] | null;
   commentBody: CommentBody;
   votesData: CommentVotesData;
};

export type Vote = {
   forumId: string;
   commentId: string;
   voteId: string;
   threadId: string;
   vote: number;
   votePrev: number;
   recipientUserId: string;
   voterUserId: string;
};

export type LiveThread = {
   threadId: string;
   forumId: string;
};

export type LiveThreadsMessage = {
   threads: LiveThread[];
   added: string[];
   removed: string[];
   updatedAt: string;
};

export type RecentActiveUser = {
   userId: string;
   lastActiveAt: string;
};

export type RecentActiveUsersForum = {
   forumId: string;
   users: RecentActiveUser[];
};

export type RecentActiveUsersMessage = {
   windowMinutes: number;
   forums: RecentActiveUsersForum[];
   updatedAt: string;
};

export type BackfillStatus = 'started' | 'in_progress' | 'completed' | 'failed';

export type BackfillForumProgress = {
   forumId: string;
   count: number;
   completed: boolean;
};

export type BackfillProgressMessage = {
   backfillId: string;
   status: BackfillStatus;
   hours: number;
   startedAt: string;
   earliestTime: string;
   updatedAt: string;
   finishedAt: string | null;
   forumsTotal: number;
   forumsCompleted: number;
   totalComments: number;
   forums: BackfillForumProgress[];
   error: string | null;
};

export type TickEvent = {
   readonly eventType: 'COMMENT' | 'TYPING' | 'VOTE' | 'MEDIA';
   readonly voteDirection?: number | null;
   readonly commentId?: string | null;
   readonly threadId?: string | null;
   readonly mediaPath?: string;
   readonly sourceUrl?: string;
};

export type OutdatedUsersBackfillProgressMessage = {
   startedAt: string;
   status: 'counting' | 'started' | 'in_progress' | 'completed';
   total: number | null;
   processed: number;
   updated: number;
   failed: number;
   updatedAt: string;
};

export type ContainerMetricsMessage = {
   id: string;
   containerId: string;
   containerName: string;
   serviceName: string;
   replicaIndex: number;
   collectedAt: string;
   collectorHost: string;
   cpuUsagePercent: number;
   memoryUsageBytes: number;
   memoryLimitBytes: number;
   memoryUsagePercent: number;
   networkRxBytes: number;
   networkTxBytes: number;
   blockReadBytes: number;
   blockWriteBytes: number;
};