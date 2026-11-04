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
