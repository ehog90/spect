import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { listOf, listResult, readOnly } from '../../../common/utils/mcp-schema';
import { type SearchArgs, searchPage } from './comment.tools';
import { CommentRepositoryService } from '../services/comment-repository.service';
import {
  CommentDto,
  CommentSearchPage,
  toCommentDto,
} from '../dto/comment.dto';
import {
  clamp,
  QUERY_SYNTAX,
  queryParam,
  stringListParam,
} from '../utils/comment-search';

const REGORING_DEFINITION =
  'Regorings are comments that mention the watched regor keywords; Spect saves them separately from the other comments.';
const MS_PER_DAY = 86_400_000;

@Injectable()
export class RegoringTools {
  constructor(private readonly commentRepository: CommentRepositoryService) {}

  @Tool({
    name: 'get_last_regorings',
    title: 'Get last regorings',
    description:
      REGORING_DEFINITION +
      ' Get the most recent regorings of all users, newest first, optionally limited to one forum. Without days: the last 14 days, at most 200; with days the number of regorings is not capped, so pass limit when only the newest few are needed. Use offset to page through older ones.',
    inputSchema: z.object({
      days: z
        .number()
        .int()
        .nullable()
        .default(null)
        .describe(
          'Look back this many days (1-365). Omit it for the last 14 days, with at most 200 regorings. When you give it, the number of regorings is not capped.',
        ),
      forumId: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Only return regorings of this forum (Disqus forum ID). Omit for all forums.',
        ),
      limit: z
        .number()
        .int()
        .nullable()
        .default(null)
        .describe(
          'Maximum number of comments. Without days: 1-200, default 50. With days: no upper limit, and all regorings of the period are returned when omitted.',
        ),
      offset: z
        .number()
        .int()
        .default(0)
        .describe('Number of newest comments to skip, for paging (default 0).'),
    }),
    outputSchema: listOf(CommentDto),
    annotations: readOnly('Get last regorings'),
  })
  async getLastRegorings({
    days,
    forumId,
    limit,
    offset,
  }: {
    days: number | null;
    forumId: string | null;
    limit: number | null;
    offset: number;
  }) {
    // A period the caller gave is the bound, so it is not capped by a count; 0 reads them all.
    const take =
      days !== null
        ? limit !== null
          ? Math.max(limit, 1)
          : 0
        : clamp(limit ?? 50, 1, 200);
    const comments = await this.commentRepository.getLatestRegorings(
      clamp(days ?? 14, 1, 365) * MS_PER_DAY,
      forumId === null || forumId.trim().length === 0 ? null : forumId,
      take,
      Math.max(offset, 0),
    );
    return listResult(comments.map(toCommentDto));
  }

  @Tool({
    name: 'get_user_regorings',
    title: 'Get regorings by user',
    description:
      REGORING_DEFINITION +
      ' Get the regorings posted by one user, newest first, regardless of age.',
    inputSchema: z.object({
      userId: z
        .string()
        .describe(
          'Disqus user ID. Use search_users to find it when only a name is known.',
        ),
      limit: z
        .number()
        .int()
        .default(50)
        .describe('Maximum number of comments (1-200, default 50).'),
    }),
    outputSchema: listOf(CommentDto),
    annotations: readOnly('Get regorings by user'),
  })
  async getUserRegorings({ userId, limit }: { userId: string; limit: number }) {
    const comments = await this.commentRepository.getRegoringsByUser(
      userId,
      clamp(limit, 1, 200),
    );
    return listResult(comments.map(toCommentDto));
  }

  @Tool({
    name: 'search_regorings',
    title: 'Search regorings by content and user',
    description:
      REGORING_DEFINITION +
      ' Search all saved regorings by text, author and/or forum, newest first, and return them to you. All criteria are optional; without any, the newest regorings of all forums are returned. ' +
      QUERY_SYNTAX +
      ' ' +
      'texts is the simple form: a list of plain texts combined with matchAll; use either query or texts. Results are paged: pass the returned NextCursor as before for older regorings. Only use it when the user explicitly asks you to read, summarise, analyse or quote the regorings; to just show them to the user, use build_regoring_search instead, which lets the client load them.',
    inputSchema: z.object({
      query: queryParam('Boolean text query object, see the tool description.'),
      texts: stringListParam(
        'Simple form instead of query: plain texts to look for in the regoring body. Omit to search by author and/or forum only.',
      ),
      matchAll: z
        .boolean()
        .default(true)
        .describe(
          'When several texts are given: true (default) requires all of them, false any of them.',
        ),
      userIds: stringListParam(
        'Only return regorings of these Disqus user IDs. Use search_users to find an ID from a name.',
      ),
      forumIds: stringListParam(
        'Only return regorings of these Disqus forum IDs.',
      ),
      limit: z
        .number()
        .int()
        .default(20)
        .describe('Maximum number of regorings per page (1-100, default 20).'),
      before: z
        .string()
        .nullable()
        .default(null)
        .describe('NextCursor of the previous page. Omit for the first page.'),
    }),
    outputSchema: CommentSearchPage,
    annotations: readOnly('Search regorings by content and user'),
  })
  async searchRegorings(args: SearchArgs) {
    return searchPage(args, (search) =>
      this.commentRepository.searchRegorings(search),
    );
  }
}
