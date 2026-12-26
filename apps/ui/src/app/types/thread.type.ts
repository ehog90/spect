export type Thread = {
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
   /** When the thread was streamed live, oldest first; absent if it never was. */
   streamingTimeWindows?: StreamingTimeWindow[];
};

/** ISO-8601 UTC bounds of one live streaming interval. */
export type StreamingTimeWindow = {
   from: string;
   to: string;
};

/** Comments written and votes cast by a user in one 10-minute window. */
export type ThreadUserBucket = {
   bucket: string;
   comments: number;
   upvotes: number;
   downvotes: number;
};

/** A user's replies to and votes on another user's comments. */
export type ThreadUserPartner = {
   userId: string;
   replies: number;
   upvotes: number;
   downvotes: number;
};

export type ThreadUser = {
   userId: string;
   /** From the user's comments; null for users who only voted. */
   displayName: string | null;
   userName: string | null;
   replies: number;
   receivedReplies: number;
   receivedUpvotes: number;
   receivedDownvotes: number;
   buckets: ThreadUserBucket[];
   partners: ThreadUserPartner[];
};

/** `GET /api/threads/{id}/user-activity`, most active users first. */
export type ThreadUserActivity = {
   users: ThreadUser[];
};

/**
 * What the main screen's thread list is currently showing: a text search (which ignores the time window)
 * or the most active threads of a time window.
 */
export type ThreadListQuery =
   | { kind: 'search'; term: string; limit: number }
   | { kind: 'window'; todayOnly: boolean; hoursBackward: number; limit: number };

/** One 10-minute activity bucket of a thread, as returned by `GET /api/threads/{id}/stats`. */
export type ThreadStatPoint = {
   /** ISO-8601 UTC start of the 10-minute window. */
   bucket: string;
   comments: number;
   /** Votes cast (up or down), bucketed by ingestion time. */
   votes: number;
   /** Downvotes only (a subset of `votes`); absent until the backend reports it. */
   downvotes?: number;
};
