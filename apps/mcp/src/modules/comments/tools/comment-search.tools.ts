import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { readOnly } from '../../../common/utils/mcp-schema';
import {
  CommentRepositoryService,
  type CommentSearch,
} from '../services/comment-repository.service';
import {
  type CommentDto,
  CommentSearchQuery,
  toCommentDto,
} from '../dto/comment.dto';
import {
  clamp,
  QUERY_SYNTAX,
  queryParam,
  resolveCriteria,
  stringListParam,
} from '../utils/comment-search';
import type { CommentTextQueryNode } from '../utils/comment-text-query';
import type { Comment } from '@ehog90/spect-entities';

type BuildArgs = {
  query: CommentTextQueryNode | null;
  userIds: (string | null)[] | null;
  forumIds: (string | null)[] | null;
  limit: number;
  process: boolean;
};

const limitParam = (what: string) =>
  z
    .number()
    .int()
    .default(20)
    .describe(
      `How many ${what} the client shows per page (1-100, default 20). Use the number the user asked for, if any.`,
    );

@Injectable()
export class CommentSearchTools {
  constructor(private readonly commentRepository: CommentRepositoryService) {}

  @Tool({
    name: 'build_comment_search',
    title: 'Build a comment search for the client',
    description:
      'Build a comment search that the client runs and shows to the user. By default (process false) no comments are loaded and you do not see them. ' +
      'Use it for every request about comments: showing, listing or searching them ("mutasd", "listázd", "keress"), ' +
      "a user's last comments (userIds only), the last comments of a forum (forumIds only), of a user in a forum (both), " +
      'or comments by their text (query), optionally narrowed by author and forum. All criteria are optional: without any ("mutasd a legutóbbi kommenteket"), the client lists the newest comments of all forums. ' +
      QUERY_SYNTAX +
      ' ' +
      'When the user asks for comments about a topic (for example "autistázó kommentek"), build the query yourself from several stems and related words in an or ' +
      '(for example {"or":[{"contains":"autis"},{"contains":"autiz"},{"contains":"asperger"}]}), without loading any comments; avoid terms so short or general that they match unrelated words. ' +
      'Results are always newest first. Returns the normalised query, and with process true also the matching comments.',
    inputSchema: z.object({
      query: queryParam(
        'Text query object (contains / not / and / or), see the tool description. Omit it (or pass {}) to list comments by author and/or forum only, or the newest comments of all forums.',
      ),
      userIds: stringListParam(
        'Only comments of these Disqus user IDs. Use search_users to find an ID from a name.',
      ),
      forumIds: stringListParam(
        'Only comments of these Disqus forum IDs (DisqusId of get_watched_forums).',
      ),
      limit: limitParam('comments'),
      process: z
        .boolean()
        .default(false)
        .describe(
          'Leave false. Set true only when the user explicitly asks you to work with the content of the comments: ' +
            'review them ("nézd át"), say what they are about ("miről szólnak"), summarise, analyse, judge or quote them, look up their context, or answer a question about what they say. ' +
            'Showing, listing or searching comments is never a reason to set it. When true, the matching comments are returned to you.',
        ),
    }),
    outputSchema: CommentSearchQuery,
    annotations: readOnly('Build a comment search for the client'),
  })
  async buildCommentSearch(args: BuildArgs) {
    return build(args, (search) =>
      this.commentRepository.searchComments(search),
    );
  }

  @Tool({
    name: 'build_regoring_search',
    title: 'Build a regoring search for the client',
    description:
      'Build a regoring search that the client runs and shows to the user. Regorings are comments that mention the watched regor keywords; Spect saves them separately. A bare "regor" in a request ("regor szófelhője", "regor kommentjei") is the user called regor, not a regoring: find that user with search_users and do not use this tool. Only the words regorozás / regorozott / regoring mean regorings. ' +
      'By default (process false) no regorings are loaded and you do not see them. ' +
      "Use it for every request about regorings: showing, listing or searching them, a user's regorings (userIds only), the regorings of a forum (forumIds only), or regorings by their text (query). " +
      'All criteria are optional: without any, the client lists the newest regorings of all forums. ' +
      QUERY_SYNTAX +
      ' ' +
      'Results are always newest first. Returns the normalised query, and with process true also the matching regorings.',
    inputSchema: z.object({
      query: queryParam(
        'Text query object (contains / not / and / or), see the tool description. Omit it (or pass {}) to list regorings by author and/or forum only, or the newest regorings of all forums.',
      ),
      userIds: stringListParam(
        'Only regorings of these Disqus user IDs. Use search_users to find an ID from a name.',
      ),
      forumIds: stringListParam(
        'Only regorings of these Disqus forum IDs (DisqusId of get_watched_forums).',
      ),
      limit: limitParam('regorings'),
      process: z
        .boolean()
        .default(false)
        .describe(
          'Leave false. Set true only when the user explicitly asks you to work with the content of the regorings (review, summarise, analyse, quote them). Showing, listing or searching them is never a reason to set it. When true, the matching regorings are returned to you.',
        ),
    }),
    outputSchema: CommentSearchQuery,
    annotations: readOnly('Build a regoring search for the client'),
  })
  async buildRegoringSearch(args: BuildArgs) {
    return build(args, (search) =>
      this.commentRepository.searchRegorings(search),
    );
  }
}

const build = async (
  { query, userIds, forumIds, limit, process }: BuildArgs,
  run: (search: CommentSearch) => Promise<Comment[]>,
) => {
  const resolved = resolveCriteria(query, null, true, userIds, forumIds);
  const take = clamp(limit, 1, 100);
  let comments: CommentDto[] | null = null;
  if (process) {
    const found = await run({
      userIds: resolved.userIds,
      forumIds: resolved.forumIds,
      textQuery: resolved.textQuery,
      limit: take,
    });
    comments = found.map(toCommentDto);
  }
  return {
    query: resolved.textQuery?.normalized ?? null,
    userIds: resolved.userIds,
    forumIds: resolved.forumIds,
    limit: take,
    comments,
  };
};
