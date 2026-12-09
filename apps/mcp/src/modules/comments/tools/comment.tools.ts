import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { listOf, listResult, readOnly } from '../../../common/utils/mcp-schema';
import { resolveTimeRange } from '../../../common/utils/time-range';
import { ChronologyCursor } from '../../../common/utils/chronology-cursor';
import { CommentRepositoryService } from '../services/comment-repository.service';
import {
  CommentCount,
  CommentDto,
  CommentSearchPage,
  toCommentDto,
  WordCount,
} from '../dto/comment.dto';
import {
  clamp,
  QUERY_SYNTAX,
  queryParam,
  resolveCriteria,
  stringListParam,
} from '../utils/comment-search';
import type { CommentTextQueryNode } from '../utils/comment-text-query';
import {
  buildSlidingWordCloud,
  countInto,
  countPerDay,
  topWords,
  type WordCounts,
} from '../utils/word-cloud';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

const userIdParam = () =>
  z
    .string()
    .describe(
      'Disqus user ID. Use search_users to find it when only a name is known.',
    );
const commentIdParam = () =>
  z
    .string()
    .describe(
      'Disqus comment ID (the DisqusId of a comment returned by another tool).',
    );
const lastHoursParam = () =>
  z
    .number()
    .nullable()
    .default(null)
    .describe(
      'Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.',
    );
const fromParam = () =>
  z
    .string()
    .nullable()
    .default(null)
    .describe(
      'Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.',
    );
const toParam = () =>
  z
    .string()
    .nullable()
    .default(null)
    .describe(
      'Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.',
    );
const hungarianStemParam = () =>
  z
    .boolean()
    .default(false)
    .describe(
      'Reduce words to their Hungarian stem before counting, so inflected forms are merged (default false).',
    );
const topParam = () =>
  z
    .number()
    .int()
    .default(100)
    .describe('Number of words to return (1-1000, default 100).');

type Window = {
  lastHours: number | null;
  from: string | null;
  to: string | null;
};

@Injectable()
export class CommentTools {
  constructor(private readonly commentRepository: CommentRepositoryService) {}

  @Tool({
    name: 'get_comment_count',
    title: 'Get comment count',
    description:
      'Count how many comments a user posted in a time window (at most 31 days). Use either lastHours (for example 5) or from/to, not both. Defaults to the last 24 hours.',
    inputSchema: z.object({
      userId: userIdParam(),
      lastHours: lastHoursParam(),
      from: fromParam(),
      to: toParam(),
    }),
    outputSchema: CommentCount,
    annotations: readOnly('Get comment count'),
  })
  async getCommentCount({
    userId,
    lastHours,
    from,
    to,
  }: { userId: string } & Window) {
    const range = resolveTimeRange(lastHours, from, to);
    const count = await this.commentRepository.countUserCommentsInRange(
      userId,
      range.from,
      range.to,
    );
    return {
      userId,
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      count,
    };
  }

  @Tool({
    name: 'get_user_comments',
    title: 'Get user comments in a time window',
    description:
      'Get the comments a user posted in a time window (at most 31 days), newest first. Use either lastHours (for example 5) or from/to, not both. Defaults to the last 24 hours, at most 1000 comments; when you give lastHours or from, the number of comments is not capped, so pass limit when only the newest few are needed. Each comment has a DisqusId usable with the comment tools. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; to just show comments to the user (for example "show X\'s last comments"), use build_comment_search instead, which lets the client load them.',
    inputSchema: z.object({
      userId: userIdParam(),
      lastHours: lastHoursParam(),
      from: fromParam(),
      to: toParam(),
      limit: z
        .number()
        .int()
        .nullable()
        .default(null)
        .describe(
          'Maximum number of comments. Without lastHours and from (the default last 24 hours): 1-1000, default 100. With lastHours or from: no upper limit, and all comments of the window are returned when omitted.',
        ),
    }),
    outputSchema: listOf(CommentDto),
    annotations: readOnly('Get user comments in a time window'),
  })
  async getUserComments({
    userId,
    lastHours,
    from,
    to,
    limit,
  }: { userId: string; limit: number | null } & Window) {
    const range = resolveTimeRange(lastHours, from, to);
    // A window the caller gave is the bound, so it is not capped by a count; 0 reads them all.
    const windowGiven =
      lastHours !== null || (from !== null && from.trim().length > 0);
    const take = windowGiven
      ? limit !== null
        ? Math.max(limit, 1)
        : 0
      : clamp(limit ?? 100, 1, 1000);
    const comments = await this.commentRepository.getUserCommentsInRange(
      userId,
      range.from,
      range.to,
      take,
    );
    return listResult(comments.map(toCommentDto));
  }

  @Tool({
    name: 'get_last_comments',
    title: 'Get last comments',
    description:
      'Get a user\'s most recent comments, newest first. Searches the last 31 days only, so a user with no comments in that period returns an empty list. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; to just show comments to the user (for example "show X\'s last comments"), use build_comment_search instead, which lets the client load them.',
    inputSchema: z.object({
      userId: userIdParam(),
      limit: z
        .number()
        .int()
        .default(20)
        .describe('Maximum number of comments (1-100, default 20).'),
    }),
    outputSchema: listOf(CommentDto),
    annotations: readOnly('Get last comments'),
  })
  async getLastComments({ userId, limit }: { userId: string; limit: number }) {
    const end = new Date();
    const comments = await this.commentRepository.getUserCommentsInRange(
      userId,
      new Date(end.getTime() - 31 * MS_PER_DAY),
      end,
      clamp(limit, 1, 100),
    );
    return listResult(comments.map(toCommentDto));
  }

  @Tool({
    name: 'get_word_cloud',
    title: 'Get word cloud',
    description:
      "Get the most frequent words in a user's comments in a time window (at most 31 days), as word counts sorted by frequency (ties alphabetical). Use either lastHours (for example 5) or from/to, not both. Defaults to the last 24 hours.",
    inputSchema: z.object({
      userId: userIdParam(),
      lastHours: lastHoursParam(),
      from: fromParam(),
      to: toParam(),
      hungarianStem: hungarianStemParam(),
      top: topParam(),
    }),
    outputSchema: listOf(WordCount),
    annotations: readOnly('Get word cloud'),
  })
  async getWordCloud({
    userId,
    lastHours,
    from,
    to,
    hungarianStem,
    top,
  }: { userId: string; hungarianStem: boolean; top: number } & Window) {
    const range = resolveTimeRange(lastHours, from, to);
    const counts: WordCounts = new Map();
    for await (const message of this.commentRepository.getUserCommentMessagesInRange(
      userId,
      range.from,
      range.to,
    )) {
      countInto(message, hungarianStem, counts);
    }
    return listResult(topWords(counts, clamp(top, 1, 1000)));
  }

  @Tool({
    name: 'get_word_cloud_window',
    title: 'Get sliding-window word cloud',
    description:
      "Get the most frequent words in a user's comments in a window of a given number of days, optionally slid back in time (for example the 5 days that ended 30 days ago). The window may reach at most 365 days into the past (days + offsetDays <= 365). Sorted by frequency (ties alphabetical). Days are whole UTC days and today counts as the newest day.",
    inputSchema: z.object({
      userId: userIdParam(),
      days: z
        .number()
        .int()
        .default(5)
        .describe('Window length in days (1-365, default 5).'),
      offsetDays: z
        .number()
        .int()
        .default(0)
        .describe(
          'How many days the end of the window is moved back from today (0 = the latest days; days + offsetDays must not exceed 365).',
        ),
      hungarianStem: hungarianStemParam(),
      top: topParam(),
    }),
    outputSchema: listOf(WordCount),
    annotations: readOnly('Get sliding-window word cloud'),
  })
  async getWordCloudWindow({
    userId,
    days,
    offsetDays,
    hungarianStem,
    top,
  }: {
    userId: string;
    days: number;
    offsetDays: number;
    hungarianStem: boolean;
    top: number;
  }) {
    if (days < 1 || days > 365) {
      throw new ArgumentError('days must be between 1 and 365.');
    }
    if (offsetDays < 0 || days + offsetDays > 365) {
      throw new ArgumentError(
        `offsetDays must be between 0 and ${365 - days} for days=${days}.`,
      );
    }

    // The window ends at the start of tomorrow (UTC) so today is included; day 0 is today.
    const now = new Date();
    const endUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
    );
    const totalDays = days + offsetDays;
    const rows = [];
    for await (const row of this.commentRepository.getUserCommentTimesAndMessagesInRange(
      userId,
      new Date(endUtc.getTime() - totalDays * MS_PER_DAY),
      endUtc,
    )) {
      rows.push(row);
    }
    const cloud = buildSlidingWordCloud(
      countPerDay(rows, endUtc, totalDays, hungarianStem),
      endUtc,
      days,
      offsetDays,
    );

    // Slide the latest window back by applying the per-day diffs up to the requested offset.
    const counts: WordCounts = new Map(cloud.words);
    for (const step of cloud.steps.filter((s) => s.offsetDays <= offsetDays)) {
      for (const [word, delta] of step.delta) {
        const value = (counts.get(word) ?? 0) + delta;
        if (value <= 0) {
          counts.delete(word);
        } else {
          counts.set(word, value);
        }
      }
    }
    return listResult(topWords(counts, clamp(top, 1, 1000)));
  }

  @Tool({
    name: 'get_comment_parents',
    title: 'Get comment parents',
    description:
      'Get the parent chain of a comment, ordered from the top-level root comment down to its direct parent. Returns an empty list for a top-level comment.',
    inputSchema: z.object({ commentId: commentIdParam() }),
    outputSchema: listOf(CommentDto),
    annotations: readOnly('Get comment parents'),
  })
  async getCommentParents({ commentId }: { commentId: string }) {
    const parents = await this.commentRepository.getCommentParents(commentId);
    if (parents === null) {
      throw new ArgumentError(`No comment with ID ${commentId}.`);
    }
    return listResult(parents.map(toCommentDto));
  }

  @Tool({
    name: 'get_comment_replies',
    title: 'Get comment replies',
    description:
      'Get the answer chain below a comment: all replies, nested at any depth, ordered by time (oldest first).',
    inputSchema: z.object({
      commentId: commentIdParam(),
      limit: z
        .number()
        .int()
        .default(500)
        .describe('Maximum number of replies (1-1000, default 500).'),
    }),
    outputSchema: listOf(CommentDto),
    annotations: readOnly('Get comment replies'),
  })
  async getCommentReplies({
    commentId,
    limit,
  }: {
    commentId: string;
    limit: number;
  }) {
    const replies = await this.commentRepository.getCommentReplies(
      commentId,
      clamp(limit, 1, 1000),
    );
    if (replies === null) {
      throw new ArgumentError(`No comment with ID ${commentId}.`);
    }
    return listResult(replies.map(toCommentDto));
  }

  @Tool({
    name: 'get_comment_thread_context',
    title: 'Get comment thread context',
    description:
      'Get what else was said in the same thread around a comment: comments posted within the given number of hours before and after the comment, ordered by time (oldest first). Includes the comment itself.',
    inputSchema: z.object({
      commentId: commentIdParam(),
      hours: z
        .number()
        .default(1)
        .describe('Hours before and after the comment time (0-24, default 1).'),
      limit: z
        .number()
        .int()
        .default(200)
        .describe('Maximum number of comments (1-1000, default 200).'),
    }),
    outputSchema: listOf(CommentDto),
    annotations: readOnly('Get comment thread context'),
  })
  async getCommentThreadContext({
    commentId,
    hours,
    limit,
  }: {
    commentId: string;
    hours: number;
    limit: number;
  }) {
    const context = await this.commentRepository.getCommentThreadContext(
      commentId,
      clamp(hours, 0, 24) * MS_PER_HOUR,
      clamp(limit, 1, 1000),
    );
    if (context === null) {
      throw new ArgumentError(`No comment with ID ${commentId}.`);
    }
    return listResult(context.map(toCommentDto));
  }

  @Tool({
    name: 'search_comments',
    title: 'Search comments by content and user',
    description:
      'Search all saved comments by text, author and/or forum, newest first, and return them to you. All criteria are optional; without any, the newest comments of all forums are returned. ' +
      QUERY_SYNTAX +
      ' ' +
      'texts is the simple form: a list of plain texts combined with matchAll; use either query or texts. Results are paged: pass the returned NextCursor as before for older comments. Searching by text without userIds scans the archive and can be slow, so prefer adding userIds or forumIds when known. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; to just show comments to the user (for example "show X\'s last comments"), use build_comment_search instead, which lets the client load them.',
    inputSchema: z.object({
      query: queryParam('Boolean text query object, see the tool description.'),
      texts: stringListParam(
        'Simple form instead of query: plain texts to look for in the comment body, for example ["budget", "tax"]. Omit to search by author only.',
      ),
      matchAll: z
        .boolean()
        .default(true)
        .describe(
          'When several texts are given: true (default) requires a comment to contain all of them, false requires any of them.',
        ),
      userIds: stringListParam(
        'Only return comments of these Disqus user IDs. Use search_users to find an ID from a name.',
      ),
      forumIds: stringListParam(
        'Only return comments of these Disqus forum IDs.',
      ),
      limit: z
        .number()
        .int()
        .default(20)
        .describe('Maximum number of comments per page (1-100, default 20).'),
      before: z
        .string()
        .nullable()
        .default(null)
        .describe('NextCursor of the previous page. Omit for the first page.'),
    }),
    outputSchema: CommentSearchPage,
    annotations: readOnly('Search comments by content and user'),
  })
  async searchComments(args: SearchArgs) {
    return searchPage(args, (search) =>
      this.commentRepository.searchComments(search),
    );
  }
}

export type SearchArgs = {
  query: CommentTextQueryNode | null;
  texts: (string | null)[] | null;
  matchAll: boolean;
  userIds: (string | null)[] | null;
  forumIds: (string | null)[] | null;
  limit: number;
  before: string | null;
};

/** One page of a comment or regoring search, with the cursor of the next page when this one is full. */
export const searchPage = async (
  { query, texts, matchAll, userIds, forumIds, limit, before }: SearchArgs,
  run: (
    search: Parameters<CommentRepositoryService['searchComments']>[0],
  ) => ReturnType<CommentRepositoryService['searchComments']>,
) => {
  const {
    textQuery,
    userIds: userList,
    forumIds: forumList,
  } = resolveCriteria(query, texts, matchAll, userIds, forumIds);
  let beforeCursor: ChronologyCursor | null = null;
  if (before) {
    beforeCursor = ChronologyCursor.tryParse(before);
    if (beforeCursor === null) {
      throw new ArgumentError(
        'before is invalid; pass the NextCursor of the previous page.',
      );
    }
  }
  const take = clamp(limit, 1, 100);
  const comments = await run({
    userIds: userList,
    forumIds: forumList,
    textQuery,
    limit: take,
    before: beforeCursor,
  });
  const last =
    comments.length === take ? comments[comments.length - 1].comment : null;
  const nextCursor = last?.disqusId
    ? ChronologyCursor.from(last).encode()
    : null;
  return { comments: comments.map(toCommentDto), nextCursor };
};
