// --- Vote/comment timeline (replay endpoint) -----------------------------
// GET /api/votes/timeline — votes + comments from a trailing window, merged
// into one stream ascending by `time`. Type-specific fields are present but
// null when not applicable, so the union discriminates on `type`.
export type TimelineEventType = 'vote' | 'comment' | 'reply';

type TimelineEventCommon = {
   /** UTC ISO timestamp (vote = ingestion time, comment = Disqus post time). */
   time: string;
   forumId: string;
   threadId: string | null;
   commentId: string | null;
};

export type TimelineVoteEvent = {
   type: 'vote';
   voterUserId: string;
   /** The voted comment's author. */
   recipientUserId: string;
   /** 1 = up, -1 = down. */
   vote: number;
   authorUserId: null;
   authorDisplayName: null;
   parentCommentId: null;
} & TimelineEventCommon;

export type TimelineCommentEvent = {
   type: 'comment';
   authorUserId: string;
   authorDisplayName: string | null;
   voterUserId: null;
   recipientUserId: null;
   vote: null;
   parentCommentId: null;
} & TimelineEventCommon;

export type TimelineReplyEvent = {
   type: 'reply';
   /** The replier. */
   authorUserId: string;
   authorDisplayName: string | null;
   /** Parent comment's author; null when the parent predates the window. */
   recipientUserId: string | null;
   parentCommentId: string;
   voterUserId: null;
   vote: null;
} & TimelineEventCommon;

export type TimelineEvent = TimelineVoteEvent | TimelineCommentEvent | TimelineReplyEvent;

export type VotesTimeline = {
   /** The scoped forum, or null when all forums are merged. */
   forumId: string | null;
   from: string;
   to: string;
   totalVotes: number;
   totalComments: number;
   totalReplies: number;
   /** Ascending by `time`. */
   events: TimelineEvent[];
};
