import type { Comment } from '@ehog90/spect-entities';
import * as z from 'zod';

import { CommentTextQueryNodeSchema } from './comment-text-query.schema';

export const CommentDto = z
  .object({
    disqusId: z
      .string()
      .nullable()
      .describe(
        'Disqus comment ID. Use it with the comment tools (parents, replies, thread context).',
      ),
    time: z.string().describe('When the comment was posted, ISO 8601.'),
    forumId: z
      .string()
      .nullable()
      .describe('ID of the Disqus forum (site) the comment belongs to.'),
    threadId: z
      .string()
      .nullable()
      .describe(
        'Disqus thread ID. Use it with the thread tools (get_thread_stats, get_thread_comments).',
      ),
    threadName: z
      .string()
      .nullable()
      .describe('Title of the thread the comment was posted in.'),
    threadLink: z
      .string()
      .nullable()
      .describe('URL of the thread the comment was posted in.'),
    authorUserId: z
      .string()
      .nullable()
      .describe(
        "Disqus user ID of the comment's author. Use get_user_details for the user's custom name, which takes priority over the Disqus display name.",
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
  .describe('A Disqus comment together with the thread it was posted in.');

export type CommentDto = z.infer<typeof CommentDto>;

/** `default(DateTime)` of .NET, written for a comment without a time. */
const DEFAULT_TIME = '0001-01-01T00:00:00';

export const toCommentDto = (comment: Comment): CommentDto => ({
  disqusId: comment.comment?.disqusId ?? null,
  time: comment.comment?.time
    ? new Date(comment.comment.time).toISOString()
    : DEFAULT_TIME,
  forumId: comment.forum ?? null,
  threadId: comment.thread?.threadId ?? null,
  threadName: comment.thread?.name ?? null,
  threadLink: comment.thread?.link ?? null,
  authorUserId: comment.comment?.author?.userId ?? null,
  authorDisplayName: comment.comment?.author?.displayName ?? null,
  authorUserName: comment.comment?.author?.username ?? null,
  message: comment.comment?.message?.raw ?? null,
  imageCount: comment.images?.length ?? 0,
});

export const CommentSearchQuery = z
  .object({
    query: CommentTextQueryNodeSchema.nullable().describe(
      'The normalised text query object (contains / not / and / or). Null when listing by author and/or forum only.',
    ),
    userIds: z
      .array(z.string())
      .describe(
        'Only comments of these Disqus user IDs. Empty for any author.',
      ),
    forumIds: z
      .array(z.string())
      .describe(
        'Only comments of these Disqus forum IDs. Empty for all forums.',
      ),
    limit: z
      .number()
      .int()
      .describe('Number of comments the client shows per page, newest first.'),
    comments: z
      .array(CommentDto)
      .nullable()
      .describe(
        'The matching comments, newest first, only when process was true. Null otherwise: the client loads and shows them, and you do not see them.',
      ),
  })
  .describe(
    'A comment search for the client to run. It holds the query, and the matching comments only when process was requested.',
  );

export const CommentSearchPage = z
  .object({
    comments: z.array(CommentDto).describe('Matching comments, newest first.'),
    nextCursor: z
      .string()
      .nullable()
      .describe(
        'Pass as before to get the next (older) page. Null when the page was not full, so there are no more results.',
      ),
  })
  .describe('One page of comment search results, newest first.');

export const CommentCount = z
  .object({
    userId: z
      .string()
      .describe('Disqus user ID the comments were counted for.'),
    from: z
      .string()
      .describe(
        'Start of the counted window (inclusive), ISO 8601 with offset.',
      ),
    to: z
      .string()
      .describe('End of the counted window (exclusive), ISO 8601 with offset.'),
    count: z
      .number()
      .int()
      .describe('Number of comments the user posted within the window.'),
  })
  .describe('Number of comments a user posted in a time window.');

export const WordCount = z
  .object({
    word: z
      .string()
      .describe('The word, stemmed when Hungarian stemming was requested.'),
    count: z
      .number()
      .int()
      .describe('Number of occurrences of the word in the analysed comments.'),
  })
  .describe("How often a word occurs in a user's comments.");

export const RecentActiveUser = z
  .object({
    userId: z
      .string()
      .nullable()
      .describe(
        "Disqus user ID. Use get_user_details for the user's name; a custom name takes priority over the Disqus display name.",
      ),
    lastCommentTime: z
      .string()
      .describe('When the user last commented in the forum, ISO 8601.'),
    commentCount: z
      .number()
      .int()
      .describe(
        'Number of comments the user posted in the forum within the analysed recent comments.',
      ),
  })
  .describe('A user who recently commented in a forum.');

export const ForumUserActivity = z
  .object({
    forumId: z
      .string()
      .nullable()
      .describe('Disqus forum ID. Use get_watched_forum for the forum name.'),
    users: z
      .array(RecentActiveUser)
      .describe(
        'Users who recently commented in the forum, most recently active first.',
      ),
  })
  .describe('Recently active users of one forum.');
