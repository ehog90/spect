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

/** Who upvoted, downvoted and replied to whom. */
export type RelationMaps = Pick<ForumVoteRelations, 'upvotesByVoter' | 'downvotesByVoter' | 'repliesByReplier'>;

/** Comments and votes of one time bucket. */
export type EngagementBucket = {
   /** Bucket start, ISO 8601 UTC. */
   bucket: string;
   comments: number;
   upvotes: number;
   downvotes: number;
};

/** What the analyses of the 3D views work on; without the optional parts they are left out. */
export type InteractionData = RelationMaps & {
   activity?: EngagementBucket[];
   /** Comments per author userId. */
   commentsByUser?: Record<string, number>;
   /** First activity per userId, ISO 8601, to tell who arrived during a flare-up. */
   firstSeen?: Record<string, string>;
};

export type CampAnalysis = {
   /** The two sides of the main conflict, the larger one first. */
   camps: [string[], string[]];
   /** The camps explain the downvotes well enough to be shown as real. */
   split: boolean;
   /** Share of the camps' votes that are upvotes within or downvotes across, 0–1. */
   fit: number;
   /** Downvote share of the votes within a camp, 0–1. */
   withinDownShare: number;
   /** Downvote share of the votes between the camps, 0–1. */
   acrossDownShare: number;
   totalDownvotes: number;
   /** Who received the most downvotes. */
   mostDownvoted: { userId: string; downvotes: number } | null;
};

export type RoleMember = {
   userId: string;
   /** The number the role is ranked by. */
   value: number;
};

/** A commenter and who of the compared group they never exchanged a reply with. */
export type SilentCommenter = {
   userId: string;
   comments: number;
   silent: number;
   /** The first few of the silent ones, the most active first. */
   partners: string[];
};

export type SilentGroup = {
   commenters: number;
   /** Size of the compared group: the most active third of the commenters. */
   size: number;
   /** Members of the group with at least one silent partner, the most active first. */
   members: SilentCommenter[];
};

export type InteractionRoles = {
   /** Most replied to. */
   magnets: RoleMember[];
   /** Mostly downvoted. */
   provocateurs: RoleMember[];
   /** Voted without commenting or replying; null when comment counts are unknown. */
   voters: RoleMember[] | null;
   voterCount: number;
};

export type EscalationBar = {
   /** Start of the bar, ms. */
   start: number;
   upvotes: number;
   downvotes: number;
   comments: number;
   /** The downvote share of this bar stands out. */
   hot: boolean;
};

export type Escalation = {
   bars: EscalationBar[];
   /** Bar width, ms. */
   step: number;
   /** Downvote share of all votes, 0–1. */
   downShare: number;
   /** The hottest run of hot bars; null when the downvote share never stood out. */
   flashpoint: {
      from: number;
      to: number;
      downShare: number;
      /** Users first seen during it. */
      arrivals: string[];
   } | null;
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
   /** Hourly, by the post time of the comments; oldest first, empty hours omitted. */
   activity: EngagementBucket[];
   /** authorId → comments posted in the window. */
   commentsByUser: Record<string, number>;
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
} & UserVoteWindow;

/** The `vote` filter of the vote endpoints: `up` / `down` only, or both. */
export type UserVoteFilter = 'all' | UserVoteDirection;

/** The window of a vote query: fixed (`from`/`to`, a reopened answer) or ending now (`lastHours`, a refresh). */
export type UserVoteWindow = { from: string; to: string } | { lastHours: number };

/**
 * `GET /api/votes/user-votes-received`: the votes a user's comments received in a window of their post time. Every
 * count is votes, not comments; each voter counts once per comment.
 */
export type UserVotesReceived = {
   userId: string;
   from: string;
   to: string;
   vote: UserVoteFilter;
   /** `0` when `vote` is `down`. */
   upvotes: number;
   /** `0` when `vote` is `up`. */
   downvotes: number;
   /** The user's comments in the window with at least one counted vote. */
   commentCount: number;
   /** Different users who voted, also those not in `voters`. */
   voterCount: number;
   /** The users who voted on the user most, at most 20. */
   voters: VotingUser[];
   forums: VotedForum[];
   /** The threads with the most received votes, at most 10. */
   threads: VotedThread[];
   bucketHours: 1 | 24;
   /** Received votes per bucket of the user's comment post time, oldest first, contiguous. */
   timeline: VoteBucket[];
   /** The user's voted comments, newest first, at most the requested limit. */
   comments: ReceivedVoteComment[];
   commentsTruncated: boolean;
};

export type VotingUser = {
   voterUserId: string;
   upvotes: number;
   downvotes: number;
};

/** One of the user's comments with the votes it received (by the filter). */
export type ReceivedVoteComment = {
   upvotes: number;
   downvotes: number;
   comment: Comment;
};

/** Query of `GET /api/votes/user-votes-received`; the same parameters as `user-votes`. */
export type UserVotesReceivedQuery = UserVotesQuery;

/** `GET /api/votes/user-vote-balance`: the votes a user gave and got in a window, side by side. */
export type UserVoteBalance = {
   userId: string;
   from: string;
   to: string;
   vote: UserVoteFilter;
   /** Votes the user cast; `userCount` = different authors voted on. */
   given: VoteBalanceSide;
   /** Votes the user's comments received; `userCount` = different voters. */
   received: VoteBalanceSide;
   /** Different users votes were exchanged with, in either direction. */
   partnerCount: number;
   /** The users the most votes were exchanged with (given + received), at most 20. */
   partners: VotePartner[];
   bucketHours: 1 | 24;
   /**
    * Both directions per bucket, oldest first, contiguous. Given votes are bucketed by the post time of the comment
    * voted on, received ones by the post time of the user's own comment.
    */
   timeline: VoteBalanceBucket[];
};

export type VoteBalanceSide = {
   upvotes: number;
   downvotes: number;
   userCount: number;
};

export type VotePartner = {
   userId: string;
   /** The user → this partner's comments. */
   givenUpvotes: number;
   givenDownvotes: number;
   /** This partner → the user's comments. */
   receivedUpvotes: number;
   receivedDownvotes: number;
};

/** A vote balance being loaded; `data` is the last loaded one. */
export type VoteBalanceState = {
   data: UserVoteBalance | null;
   loading: boolean;
   failed: boolean;
};

/** The tones a vote balance draws up- and downvotes with; the soft ones are for received votes. */
export type VoteShades = {
   up: string;
   down: string;
   upSoft: string;
   downSoft: string;
};

/** A quick choice of a look-back window. */
export type VoteWindowPreset = {
   hours: number;
   label: string;
};

/** One of the two columns of a vote balance view. */
export type VoteBalanceSideView = {
   key: 'given' | 'received';
   label: string;
   icon: 'paper-plane' | 'inbox';
   data: VoteBalanceSide;
   people: string;
};

export type VoteBalanceBucket = {
   start: string;
   givenUpvotes: number;
   givenDownvotes: number;
   receivedUpvotes: number;
   receivedDownvotes: number;
};

/** Query of `GET /api/votes/user-vote-balance`: as `user-votes`, without `limit`. */
export type UserVoteBalanceQuery = {
   userId: string;
   vote: UserVoteFilter;
} & UserVoteWindow;

// #region Chat vote card view models

/** A row of a vote card's bar list: a user (clickable, opens the cadre sheet) or a forum. */
export type VoteBarRow = {
   key: string;
   upvotes: number;
   downvotes: number;
} & ({ userId: string; fallbackName?: string | null } | { forumId: string; label: string });

/** A comment of a vote card: the vote the user gave (one of the counts is 1), or the votes the comment got. */
export type VoteCommentItem = {
   upvotes: number;
   downvotes: number;
   comment: Comment;
};

/** A series of the vote timeline: one value per bucket, drawn above or below the axis. */
export type VoteTimelineSeries = {
   id: string;
   name: string;
   color: string;
   below: boolean;
   /** Drawn with diagonal stripes (downvotes). */
   striped?: boolean;
   values: number[];
};

// #endregion Chat vote card view models
