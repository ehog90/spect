import type { Comment } from '@app/types/comment.type';

export type VoteData = {
   upvotes: string[];
   downvotes: string[];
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

export type VotesForComment = {
   commentDisqusId: string;
   userDisqusId: string;
   votes: { [key: string]: VoteEntry };
};

export type VoteEntry = {
   time: string | Date;
   vote: number;
};

export type UserVoteSummary = {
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
};

export type ForumVoteRelations = {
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
};

export type UserVoteDirection = 'up' | 'down';

/**
 * `GET /api/votes/user-votes`: what a user upvoted and/or downvoted on comments posted in a window. The window
 * applies to the post time of the comments, not to the votes.
 */
export type UserVotes = {
   userId: string;
   /** The window actually used, ISO 8601 UTC. */
   from: string;
   to: string;
   vote: 'all' | UserVoteDirection;
   /** `0` when `vote` is `down`. */
   upvotes: number;
   /** `0` when `vote` is `up`. */
   downvotes: number;
   /** Different authors voted on, also those not in `authors`. */
   authorCount: number;
   /** The authors voted on most, at most 20. */
   authors: VotedAuthor[];
   /** Votes per forum, most votes first. */
   forums: VotedForum[];
   /** The threads voted in most, at most 10. */
   threads: VotedThread[];
   /** `1` for windows up to 48 hours, otherwise `24` (whole UTC days). */
   bucketHours: 1 | 24;
   /** Votes per bucket of comment post time, oldest first, contiguous. */
   timeline: VoteBucket[];
   /** The voted comments, newest first, at most the requested limit. Never compute statistics from it. */
   comments: UserVoteComment[];
   /** More comments were voted on than listed. */
   commentsTruncated: boolean;
};

export type VotedAuthor = {
   authorUserId: string;
   /** Disqus display name on the newest voted comment; the user's own name is preferred over it. */
   authorDisplayName: string | null;
   upvotes: number;
   downvotes: number;
};

export type VotedForum = {
   forumId: string;
   upvotes: number;
   downvotes: number;
};

export type VotedThread = {
   threadId: string;
   threadName: string | null;
   threadLink: string | null;
   forumId: string | null;
   upvotes: number;
   downvotes: number;
};

export type VoteBucket = {
   /** Bucket start, ISO 8601 UTC; it ends `bucketHours` later. */
   start: string;
   upvotes: number;
   downvotes: number;
};

export type UserVoteComment = {
   vote: UserVoteDirection;
   comment: Comment;
};

/** Query of `GET /api/votes/user-votes`: a fixed window (`from`/`to`) or a look-back (`lastHours`), not both. */
export type UserVotesQuery = {
   userId: string;
   vote: 'all' | UserVoteDirection;
   limit: number;
} & ({ from: string; to: string } | { lastHours: number });
