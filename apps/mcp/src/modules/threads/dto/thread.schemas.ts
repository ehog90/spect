// Tool schemas of the thread, forum comment and vote tools. Generated from the tools/list of the .NET server
// (SpectBackend.Mcp), so the names, descriptions and defaults are the same.
import * as z from 'zod';

import { listOf } from '../../../common/utils/mcp-schema';

// authorUserId, threadId and images are left out when null (as the .NET server did), so they are optional.
export const CompactComment = z
  .object({
    id: z.string().nullable().describe('Disqus comment ID (DisqusId).'),
    time: z.iso
      .datetime({ offset: true })
      .describe('When the comment was posted, ISO 8601.'),
    authorUserId: z
      .string()
      .nullable()
      .optional()
      .describe(
        'Disqus user ID of the author (AuthorUserId); its name is in Authors. Left out with forGeolocation.',
      ),
    threadId: z
      .string()
      .nullable()
      .optional()
      .describe(
        'Disqus thread ID; its title is in Threads. Left out when the whole result is about one thread or with forGeolocation.',
      ),
    text: z.string().nullable().describe('Raw comment text.'),
    images: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe(
        'Number of saved images attached to the comment. Left out with forGeolocation.',
      ),
  })
  .describe(
    'A comment with only what is needed to read it. Author names and thread titles are in the Authors and Threads lists of the result.',
  );

export const ForumComments = z
  .object({
    forumId: z.string().describe('Disqus forum ID.'),
    from: z.iso
      .datetime({ offset: true })
      .describe('Start of the period, UTC, ISO 8601.'),
    to: z.iso
      .datetime({ offset: true })
      .describe('End of the period (now), UTC, ISO 8601.'),
    truncated: z
      .boolean()
      .describe(
        'True when the period had more comments than limit; the newest ones are returned.',
      ),
    skipped: z
      .number()
      .int()
      .describe(
        'Comments left out because no text was left to read (forGeolocation only); 0 otherwise.',
      ),
    threads: z
      .record(z.string(), z.string())
      .describe('Title of each thread that appears in Comments, by ThreadId.'),
    authors: z
      .record(z.string(), z.string())
      .describe(
        'Display name of each author that appears in Comments, by AuthorUserId.',
      ),
    comments: z.array(CompactComment).describe('The comments, newest first.'),
  })
  .describe(
    'The comments of a forum in a period, in a compact form: names and thread titles are listed once, not on every comment.',
  );

export const ThreadDto = z
  .object({
    threadId: z
      .string()
      .nullable()
      .describe(
        'Disqus thread ID. Use it with get_thread_stats and get_thread_comments.',
      ),
    title: z.string().nullable().describe('Thread title.'),
    link: z.string().nullable().describe('URL of the thread.'),
    forumId: z
      .string()
      .nullable()
      .describe('ID of the Disqus forum (site) the thread belongs to.'),
    slug: z.string().nullable().describe('URL slug of the thread.'),
    created: z.iso
      .datetime({ offset: true })
      .describe('When the thread was created, ISO 8601.'),
    lastPush: z.iso
      .datetime({ offset: true })
      .describe('When the thread last received a comment, ISO 8601.'),
    commentCount: z
      .number()
      .int()
      .describe('Total number of comments saved for the thread.'),
  })
  .describe('A Disqus discussion thread.');

export const ForumThreadComments = z
  .object({
    forumId: z.string().describe('Disqus forum ID.'),
    thread: ThreadDto.nullable().describe(
      'The newest thread of the forum; null when the forum has none.',
    ),
    skipped: z
      .number()
      .int()
      .describe(
        'Comments left out because no text was left to read (forGeolocation only); 0 otherwise.',
      ),
    authors: z
      .record(z.string(), z.string())
      .describe(
        'Display name of each author that appears in Comments, by AuthorUserId.',
      ),
    comments: z
      .array(CompactComment)
      .describe("The thread's latest comments, newest first."),
  })
  .describe(
    'The newest thread of a forum and its latest comments, in a compact form.',
  );

export const ThreadActivityPoint = z
  .object({
    bucket: z.iso
      .datetime({ offset: true })
      .describe('Start of the 10-minute window, ISO 8601 (UTC).'),
    comments: z
      .number()
      .int()
      .describe('Number of comments posted in the window.'),
    votes: z.number().int().describe('Number of votes cast in the window.'),
  })
  .describe('Comment and vote activity of a thread in one 10-minute window.');

export const ThreadCommentDto = z
  .object({
    disqusId: z
      .string()
      .nullable()
      .describe(
        'Disqus comment ID. Use it with the comment tools (parents, replies, thread context).',
      ),
    parentDisqusId: z
      .string()
      .nullable()
      .describe(
        'Disqus comment ID of the comment this one replies to. Null for a top-level comment.',
      ),
    depth: z
      .number()
      .int()
      .describe(
        'Reply depth: 0 for a top-level comment, 1 for a reply to it, and so on.',
      ),
    time: z.iso
      .datetime({ offset: true })
      .describe('When the comment was posted, ISO 8601.'),
    authorUserId: z
      .string()
      .nullable()
      .describe(
        "Disqus user ID of the author. Use get_user_details for the user's custom name, which takes priority over the Disqus display name.",
      ),
    authorDisplayName: z
      .string()
      .nullable()
      .describe(
        'Disqus display name the author had when posting. A custom name of the user (see get_user_details) takes priority over it; it is not a former name.',
      ),
    authorUserName: z
      .string()
      .nullable()
      .describe('Disqus username (handle) of the author.'),
    message: z
      .string()
      .nullable()
      .describe('Raw comment text as written by the user.'),
    imageCount: z
      .number()
      .int()
      .describe(
        'Number of saved images attached to the comment. When above zero, get_comment_images returns their thumbnails.',
      ),
  })
  .describe("A comment inside a thread's reply tree, flattened depth-first.");

export const ThreadParticipant = z
  .object({
    userId: z.string().describe('Disqus user ID.'),
    commentCount: z
      .number()
      .int()
      .describe('Number of comments the user posted in the thread.'),
  })
  .describe('Number of comments one user posted in a thread.');

export const ThreadCommentsPage = z
  .object({
    thread: ThreadDto.nullable().describe('The thread the comments belong to.'),
    comments: z
      .array(ThreadCommentDto)
      .describe(
        'Comments of this page: top-level comments newest first, each followed directly by its replies (newest first at every level). Use Depth and ParentDisqusId to rebuild the tree.',
      ),
    participants: z
      .array(ThreadParticipant)
      .nullable()
      .describe(
        'Everyone who commented in the thread with their comment counts, most active first. Only present on the first page (no cursor), null on later pages.',
      ),
    nextCursor: z
      .string()
      .nullable()
      .describe(
        'Pass as cursor to get the next page. Null when there are no more top-level comments.',
      ),
  })
  .describe(
    "One page of a thread's comments, newest first, with replies nested under their parent.",
  );

export const ThreadText = z
  .object({
    forumId: z.string().describe('Disqus forum ID.'),
    threadId: z
      .string()
      .nullable()
      .describe('Disqus thread ID. Null when the forum has no saved thread.'),
    text: z
      .string()
      .nullable()
      .describe(
        'The thread as plain text: header, then "[time] author: message" lines, replies indented. Null when the forum has no saved thread.',
      ),
    commentCount: z
      .number()
      .int()
      .describe('Number of comments in the thread.'),
  })
  .describe('A whole thread as compact text.');

export const VotedAuthor = z
  .object({
    authorUserId: z
      .string()
      .nullable()
      .describe('Disqus user ID of the author.'),
    authorDisplayName: z
      .string()
      .nullable()
      .describe(
        'Disqus display name the author had on the newest voted comment. A custom name (get_user_details) takes priority over it.',
      ),
    upvotes: z
      .number()
      .int()
      .describe('Comments of this author the user upvoted.'),
    downvotes: z
      .number()
      .int()
      .describe('Comments of this author the user downvoted.'),
  })
  .describe('An author the user voted on.');

export const VotedForum = z
  .object({
    forumId: z.string().nullable().describe('Disqus forum ID.'),
    upvotes: z.number().int().describe('Upvotes in the forum.'),
    downvotes: z.number().int().describe('Downvotes in the forum.'),
  })
  .describe('Votes of the user in one forum.');

export const VotedThread = z
  .object({
    threadId: z.string().nullable().describe('Disqus thread ID.'),
    threadName: z.string().nullable().describe('Title of the thread.'),
    threadLink: z.string().nullable().describe('URL of the thread.'),
    forumId: z.string().nullable().describe('Disqus forum ID of the thread.'),
    upvotes: z.number().int().describe('Upvotes in the thread.'),
    downvotes: z.number().int().describe('Downvotes in the thread.'),
  })
  .describe('Votes of the user in one thread.');

export const VoteBucket = z
  .object({
    start: z.iso
      .datetime({ offset: true })
      .describe('Bucket start, ISO 8601 (UTC).'),
    upvotes: z.number().int().describe('Upvotes in the bucket.'),
    downvotes: z.number().int().describe('Downvotes in the bucket.'),
  })
  .describe('Votes on the comments posted in one time bucket.');

export const VotedComment = z
  .object({
    commentId: z.string().nullable().describe('Disqus comment ID.'),
    vote: z.string().nullable().describe('up or down.'),
    time: z.iso
      .datetime({ offset: true })
      .describe('When the comment was posted, ISO 8601.'),
    forumId: z.string().nullable().describe('Disqus forum ID.'),
    threadId: z.string().nullable().describe('Disqus thread ID.'),
    authorUserId: z
      .string()
      .nullable()
      .describe("Disqus user ID of the comment's author."),
  })
  .describe('A comment the user voted on.');

export const UserVotesCast = z
  .object({
    userId: z.string().nullable().describe('Disqus user ID of the voter.'),
    from: z.iso
      .datetime({ offset: true })
      .describe(
        'Window start (inclusive), ISO 8601. The window is applied to the post time of the comments.',
      ),
    to: z.iso
      .datetime({ offset: true })
      .describe('Window end (exclusive), ISO 8601.'),
    vote: z
      .string()
      .nullable()
      .describe('Which votes were counted: all, up or down.'),
    upvotes: z.number().int().describe('Number of comments the user upvoted.'),
    downvotes: z
      .number()
      .int()
      .describe('Number of comments the user downvoted.'),
    authorCount: z
      .number()
      .int()
      .describe('Number of different authors the user voted on.'),
    authors: z
      .array(VotedAuthor)
      .nullable()
      .describe(
        "The authors the user voted on most (upvotes + downvotes), at most 20. Use get_user_details for an author's name; the custom name takes priority over the Disqus display name.",
      ),
    forums: z
      .array(VotedForum)
      .nullable()
      .describe('Votes per forum, most votes first.'),
    threads: z
      .array(VotedThread)
      .nullable()
      .describe('The threads the user voted in most, at most 10.'),
    bucketHours: z
      .number()
      .int()
      .describe(
        'Hours per timeline bucket: 1 for windows up to 48 hours, otherwise 24.',
      ),
    timeline: z
      .array(VoteBucket)
      .nullable()
      .describe(
        'Votes per bucket of comment post time, oldest first, without gaps.',
      ),
    comments: z
      .array(VotedComment)
      .nullable()
      .describe(
        'The voted comments, newest first, at most the requested limit (only IDs and metadata, no text).',
      ),
    commentsTruncated: z
      .boolean()
      .describe(
        'True when there were more voted comments than the limit; the statistics still count all of them.',
      ),
  })
  .describe(
    'The upvotes and downvotes a user cast on comments posted in a time window, with statistics and the voted comments.',
  );

export const Voter = z
  .object({
    voterUserId: z.string().nullable().describe('Disqus user ID of the voter.'),
    upvotes: z.number().int().describe('Upvotes this voter gave.'),
    downvotes: z.number().int().describe('Downvotes this voter gave.'),
  })
  .describe('A user who voted on the comments.');

export const ReceivedVotedComment = z
  .object({
    commentId: z.string().nullable().describe('Disqus comment ID.'),
    time: z.iso
      .datetime({ offset: true })
      .describe('When the comment was posted, ISO 8601.'),
    forumId: z.string().nullable().describe('Disqus forum ID.'),
    threadId: z.string().nullable().describe('Disqus thread ID.'),
    upvotes: z
      .number()
      .int()
      .describe(
        'Upvotes the comment received (0 when only downvotes are counted).',
      ),
    downvotes: z
      .number()
      .int()
      .describe(
        'Downvotes the comment received (0 when only upvotes are counted).',
      ),
  })
  .describe('A comment of the user that received votes.');

export const UserVotesReceived = z
  .object({
    userId: z
      .string()
      .nullable()
      .describe(
        'Disqus user ID of the author whose comments received the votes.',
      ),
    from: z.iso
      .datetime({ offset: true })
      .describe(
        "Window start (inclusive), ISO 8601. The window is applied to the post time of the user's comments.",
      ),
    to: z.iso
      .datetime({ offset: true })
      .describe('Window end (exclusive), ISO 8601.'),
    vote: z
      .string()
      .nullable()
      .describe('Which votes were counted: all, up or down.'),
    upvotes: z.number().int().describe("Upvotes the user's comments received."),
    downvotes: z
      .number()
      .int()
      .describe("Downvotes the user's comments received."),
    commentCount: z
      .number()
      .int()
      .describe(
        "Number of the user's comments that received at least one counted vote.",
      ),
    voterCount: z
      .number()
      .int()
      .describe("Number of different users who voted on the user's comments."),
    voters: z
      .array(Voter)
      .nullable()
      .describe(
        "The users who voted on the user's comments most (upvotes + downvotes), at most 20. Use get_user_details for a voter's name; the custom name takes priority over the Disqus display name.",
      ),
    forums: z
      .array(VotedForum)
      .nullable()
      .describe('Received votes per forum, most votes first.'),
    threads: z
      .array(VotedThread)
      .nullable()
      .describe(
        "The threads in which the user's comments received the most votes, at most 10.",
      ),
    bucketHours: z
      .number()
      .int()
      .describe(
        'Hours per timeline bucket: 1 for windows up to 48 hours, otherwise 24.',
      ),
    timeline: z
      .array(VoteBucket)
      .nullable()
      .describe(
        'Received votes per bucket of comment post time, oldest first, without gaps.',
      ),
    comments: z
      .array(ReceivedVotedComment)
      .nullable()
      .describe(
        "The user's voted comments, newest first, at most the requested limit (only IDs and counts, no text).",
      ),
    commentsTruncated: z
      .boolean()
      .describe(
        'True when more comments received votes than the limit; the statistics still count all of them.',
      ),
  })
  .describe(
    "The upvotes and downvotes a user's comments posted in a time window received, with statistics and the voted comments.",
  );

export const VoteTotals = z
  .object({
    upvotes: z.number().int().describe('Upvotes.'),
    downvotes: z.number().int().describe('Downvotes.'),
    userCount: z
      .number()
      .int()
      .describe(
        'Different users on the other end: the authors voted on (given) or the voters (received).',
      ),
  })
  .describe('Vote totals of one direction.');

export const VotePartner = z
  .object({
    userId: z.string().nullable().describe('Disqus user ID of the other user.'),
    givenUpvotes: z
      .number()
      .int()
      .describe("Upvotes the user gave to this user's comments."),
    givenDownvotes: z
      .number()
      .int()
      .describe("Downvotes the user gave to this user's comments."),
    receivedUpvotes: z
      .number()
      .int()
      .describe("Upvotes this user gave to the user's comments."),
    receivedDownvotes: z
      .number()
      .int()
      .describe("Downvotes this user gave to the user's comments."),
  })
  .describe('A user the user exchanged votes with.');

export const VoteBalanceBucket = z
  .object({
    start: z.iso
      .datetime({ offset: true })
      .describe('Bucket start, ISO 8601 (UTC).'),
    givenUpvotes: z.number().int().describe('Upvotes given.'),
    givenDownvotes: z.number().int().describe('Downvotes given.'),
    receivedUpvotes: z.number().int().describe('Upvotes received.'),
    receivedDownvotes: z.number().int().describe('Downvotes received.'),
  })
  .describe(
    'Given and received votes on the comments posted in one time bucket.',
  );

export const UserVoteBalance = z
  .object({
    userId: z.string().nullable().describe('Disqus user ID.'),
    from: z.iso
      .datetime({ offset: true })
      .describe(
        "Window start (inclusive), ISO 8601. Applied to the post time of the comments voted on: the comments the user voted on (given) and the user's own comments (received).",
      ),
    to: z.iso
      .datetime({ offset: true })
      .describe('Window end (exclusive), ISO 8601.'),
    vote: z
      .string()
      .nullable()
      .describe('Which votes were counted: all, up or down.'),
    given: VoteTotals.nullable().describe('Votes the user gave.'),
    received: VoteTotals.nullable().describe(
      "Votes the user's comments received.",
    ),
    partnerCount: z
      .number()
      .int()
      .describe(
        'Number of different users the user exchanged votes with (in either direction).',
      ),
    partners: z
      .array(VotePartner)
      .nullable()
      .describe(
        'The users the user exchanged the most votes with (given + received), at most 20. Use get_user_details for a name.',
      ),
    bucketHours: z
      .number()
      .int()
      .describe(
        'Hours per timeline bucket: 1 for windows up to 48 hours, otherwise 24.',
      ),
    timeline: z
      .array(VoteBalanceBucket)
      .nullable()
      .describe(
        'Given and received votes per bucket of comment post time, oldest first, without gaps.',
      ),
  })
  .describe(
    'The votes a user gave and received in a time window, side by side, with the users on the other end.',
  );

export const getForumCommentsInput = z.object({
  forumId: z
    .string()
    .describe('Disqus forum ID (short name, for example preshaz-1).'),
  lastHours: z
    .number()
    .nullable()
    .describe(
      'Look back this many hours (at most 744, which is 31 days). Omit it for the last hour, with at most 200 comments. When you give it, the number of comments is not capped.',
    )
    .default(null),
  limit: z
    .number()
    .int()
    .nullable()
    .describe(
      'Maximum number of comments. Without lastHours: 1-200, default 50. With lastHours: no upper limit, and all comments of the period are returned when omitted.',
    )
    .default(null),
  forGeolocation: z
    .boolean()
    .describe(
      'Set true when you read the comments only to find places (háromszögelés, triangulation): quoted lines, links and HTML are removed, texts are cut at 1500 characters, and comments with no text left (only a picture or a link) are left out and counted in Skipped. Leave false to get the full text.',
    )
    .default(false),
});

export const getForumCommentsOutput = ForumComments;

export const getForumLastThreadCommentsInput = z.object({
  forumId: z
    .string()
    .describe('Disqus forum ID (short name, for example preshaz-1).'),
  limit: z
    .number()
    .int()
    .describe('Maximum number of comments (1-200, default 50).')
    .default(50),
  forGeolocation: z
    .boolean()
    .describe(
      'Set true when you read the comments only to find places (háromszögelés, triangulation): quoted lines, links and HTML are removed, texts are cut at 1500 characters, and comments with no text left are left out and counted in Skipped. Leave false to get the full text.',
    )
    .default(false),
});

export const getForumLastThreadCommentsOutput = ForumThreadComments;

export const getLastThreadsInput = z.object({
  hours: z
    .number()
    .int()
    .describe('Look back this many hours from now (1-168, default 24).')
    .default(24),
  search: z
    .string()
    .nullable()
    .describe('Optional text to match against the thread title or slug.')
    .default(null),
  limit: z
    .number()
    .int()
    .describe('Maximum number of threads (1-100, default 20).')
    .default(20),
});

export const getLastThreadsOutput = listOf(ThreadDto);

export const getThreadsTodayInput = z.object({
  search: z
    .string()
    .nullable()
    .describe('Optional text to match against the thread title or slug.')
    .default(null),
  limit: z
    .number()
    .int()
    .describe('Maximum number of threads (1-100, default 20).')
    .default(20),
});

export const getThreadsTodayOutput = listOf(ThreadDto);

export const getForumThreadsInput = z.object({
  forumId: z
    .string()
    .describe(
      'Disqus forum ID (short name), the DisqusId of get_watched_forums.',
    ),
  limit: z
    .number()
    .int()
    .describe('Maximum number of threads (1-100, default 20).')
    .default(20),
  before: z
    .string()
    .nullable()
    .describe(
      'Only threads created before this time, ISO 8601. Omit for the newest threads.',
    )
    .default(null),
});

export const getForumThreadsOutput = listOf(ThreadDto);

export const searchThreadsInput = z.object({
  searchString: z
    .string()
    .describe('Text to match against the thread title or slug.'),
  limit: z
    .number()
    .int()
    .describe('Maximum number of threads (1-100, default 20).')
    .default(20),
});

export const searchThreadsOutput = listOf(ThreadDto);

export const getThreadStatsInput = z.object({
  threadId: z
    .string()
    .describe(
      'Disqus thread ID (the ThreadId of a thread or comment returned by another tool).',
    ),
  hours: z
    .number()
    .int()
    .describe('Look back this many hours from now (1-168, default 24).')
    .default(24),
});

export const getThreadStatsOutput = listOf(ThreadActivityPoint);

export const getThreadCommentsInput = z.object({
  threadId: z
    .string()
    .describe(
      'Disqus thread ID (the ThreadId of a thread or comment returned by another tool).',
    ),
  limit: z
    .number()
    .int()
    .describe(
      'Number of top-level comments per page, replies not counted (1-200, default 50).',
    )
    .default(50),
  cursor: z
    .string()
    .nullable()
    .describe('NextCursor of the previous page. Omit for the first page.')
    .default(null),
});

export const getThreadCommentsOutput = ThreadCommentsPage;

export const getForumLastThreadTextInput = z.object({
  forumId: z
    .string()
    .describe('Disqus forum ID (short name, for example preshaz-1).'),
});

export const getForumLastThreadTextOutput = ThreadText;

export const getThreadTextInput = z.object({
  threadId: z
    .string()
    .describe(
      'Disqus thread ID (the ThreadId of a thread or comment returned by another tool).',
    ),
});

export const getThreadTextOutput = ThreadText;

export const getUserVotesInput = z.object({
  userId: z
    .string()
    .describe(
      'Disqus user ID of the voter. Use search_users to find it when only a name is known.',
    ),
  vote: z
    .string()
    .describe('all (default), up (only upvotes) or down (only downvotes).')
    .default('all'),
  lastHours: z
    .number()
    .nullable()
    .describe(
      'Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.',
    )
    .default(null),
  from: z
    .string()
    .nullable()
    .describe(
      'Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.',
    )
    .default(null),
  to: z
    .string()
    .nullable()
    .describe(
      'Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.',
    )
    .default(null),
  limit: z
    .number()
    .int()
    .describe(
      'Maximum number of voted comments to list (0-200, default 50). The statistics always count every vote.',
    )
    .default(50),
  process: z
    .boolean()
    .describe(
      'Leave false: the client loads and shows the statistics and the comments. Set true only when the user explicitly asks you to work with the votes: analyse, compare, explain or judge them, or answer a question about the numbers ("hány", "kiket a legtöbbször", "elemezd"). Showing or listing them is never a reason. When true, the statistics are returned to you.',
    )
    .default(false),
});

export const getUserVotesOutput = UserVotesCast;

export const getUserVotesReceivedInput = z.object({
  userId: z
    .string()
    .describe(
      'Disqus user ID of the author whose comments received the votes. Use search_users to find it when only a name is known.',
    ),
  vote: z
    .string()
    .describe('all (default), up (only upvotes) or down (only downvotes).')
    .default('all'),
  lastHours: z
    .number()
    .nullable()
    .describe(
      'Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.',
    )
    .default(null),
  from: z
    .string()
    .nullable()
    .describe(
      'Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.',
    )
    .default(null),
  to: z
    .string()
    .nullable()
    .describe(
      'Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.',
    )
    .default(null),
  limit: z
    .number()
    .int()
    .describe(
      'Maximum number of voted comments to list (0-200, default 50). The statistics always count every vote.',
    )
    .default(50),
  process: z
    .boolean()
    .describe(
      'Leave false: the client loads and shows the statistics and the comments. Set true only when the user explicitly asks you to work with the votes: analyse, compare, explain or judge them, or answer a question about the numbers ("hány", "kik a legtöbbször", "elemezd"). Showing or listing them is never a reason. When true, the statistics are returned to you.',
    )
    .default(false),
});

export const getUserVotesReceivedOutput = UserVotesReceived;

export const getUserVoteBalanceInput = z.object({
  userId: z
    .string()
    .describe(
      'Disqus user ID. Use search_users to find it when only a name is known.',
    ),
  vote: z
    .string()
    .describe('all (default), up (only upvotes) or down (only downvotes).')
    .default('all'),
  lastHours: z
    .number()
    .nullable()
    .describe(
      'Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.',
    )
    .default(null),
  from: z
    .string()
    .nullable()
    .describe(
      'Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.',
    )
    .default(null),
  to: z
    .string()
    .nullable()
    .describe(
      'Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.',
    )
    .default(null),
  process: z
    .boolean()
    .describe(
      'Leave false: the client loads and shows the balance. Set true only when the user explicitly asks you to work with the votes: analyse, compare, explain or judge them, or answer a question about the numbers ("többet adott vagy kapott", "kivel szavaznak egymásra", "elemezd"). Showing it is never a reason. When true, the statistics are returned to you.',
    )
    .default(false),
});

export const getUserVoteBalanceOutput = UserVoteBalance;
