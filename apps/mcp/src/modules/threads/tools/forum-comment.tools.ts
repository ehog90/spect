import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { readOnly } from '../../../common/utils/mcp-schema';
import { utcDateTime } from '../utils/dotnet-json';
import * as schemas from '../dto/thread.schemas';
import {
  CompactComment,
  compactAuthors,
  compactThreads,
  toCompactComment,
  toThreadDto,
} from '../dto/thread.dto';
import { ThreadRepositoryService } from '../services/thread-repository.service';
import { CommentRecord } from '../types/records';

const MAX_HOURS = 31 * 24;

/**
 * The compact comments. For places the texts are cleaned, and comments with nothing left to read are dropped and
 * counted.
 */
const compact = (
  comments: CommentRecord[],
  withThread: boolean,
  forGeolocation: boolean,
) => {
  const items: CompactComment[] = [];
  const used: CommentRecord[] = [];
  let skipped = 0;
  for (const comment of comments) {
    const item = toCompactComment(comment, withThread, forGeolocation);
    if (forGeolocation && item.text === null) {
      skipped++;
      continue;
    }
    items.push(item);
    used.push(comment);
  }
  return { items, used, skipped };
};

const requireForum = (forumId: string): string => {
  const forum = forumId?.trim() ?? '';
  if (forum.length === 0) {
    throw new ArgumentError(
      'forumId is required: use the Disqus forum ID (search_forums finds it from a name).',
    );
  }
  return forum;
};

@Injectable()
export class ForumCommentTools {
  constructor(private readonly threadRepository: ThreadRepositoryService) {}

  @Tool({
    name: 'get_forum_comments',
    title: 'Get the last comments of a forum',
    description:
      'Get the comments posted in one forum during the last hours (the last hour, at most 200 comments, when lastHours is omitted), newest first, and return them to you. With lastHours the number of comments is not capped (up to 31 days), so pass limit when only the newest few are needed. ' +
      'Use search_forums to find the forum ID from a name. Truncated is true when more comments than limit were posted in the period: ' +
      'the newest limit are returned. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; ' +
      'to just show comments to the user, use build_comment_search with forumIds, which lets the client load them.',
    inputSchema: schemas.getForumCommentsInput,
    outputSchema: schemas.getForumCommentsOutput,
    annotations: readOnly('Get the last comments of a forum'),
  })
  async getForumComments({
    forumId,
    lastHours,
    limit,
    forGeolocation,
  }: z.infer<typeof schemas.getForumCommentsInput>) {
    const forum = requireForum(forumId);
    // A period given by the caller is the bound; only the default one-hour window is capped by a count.
    const periodGiven = lastHours != null && Number.isFinite(lastHours);
    const hours = periodGiven
      ? Math.min(Math.max(lastHours, 0.01), MAX_HOURS)
      : 1;
    const take = periodGiven
      ? limit != null
        ? Math.max(limit, 1)
        : Number.POSITIVE_INFINITY
      : Math.min(Math.max(limit ?? 50, 1), 200);
    const to = new Date();
    const from = new Date(to.getTime() - hours * 3_600_000);
    // One more than asked, to tell whether the period had more comments than the limit (0 reads them all).
    const capped = Number.isFinite(take);
    const found = await this.threadRepository.getForumCommentsSince(
      forum,
      from,
      capped ? take + 1 : 0,
    );
    const truncated = capped && found.length > take;
    const { items, used, skipped } = compact(
      found.slice(0, capped ? take : undefined),
      true,
      forGeolocation,
    );
    // For places only the id, time and text matter, which saves tokens on every comment.
    return {
      forumId: forum,
      from: utcDateTime(from),
      to: utcDateTime(to),
      truncated,
      skipped,
      threads: forGeolocation ? {} : compactThreads(used),
      authors: forGeolocation ? {} : compactAuthors(used),
      comments: items,
    };
  }

  @Tool({
    name: 'get_forum_last_thread_comments',
    title: "Get the last comments of a forum's newest thread",
    description:
      'Get the newest thread of one forum (the most recently created, as get_forum_threads lists it) and its most recent comments, newest first, replies included. ' +
      'Use search_forums to find the forum ID from a name. Thread is null when the forum has no saved thread. ' +
      'Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; to just show comments to the user, use build_comment_search.',
    inputSchema: schemas.getForumLastThreadCommentsInput,
    outputSchema: schemas.getForumLastThreadCommentsOutput,
    annotations: readOnly("Get the last comments of a forum's newest thread"),
  })
  async getForumLastThreadComments({
    forumId,
    limit,
    forGeolocation,
  }: z.infer<typeof schemas.getForumLastThreadCommentsInput>) {
    const forum = requireForum(forumId);
    const [thread] = await this.threadRepository.getLastThreadsOfForum(
      forum,
      1,
      null,
    );
    if (!thread) {
      return {
        forumId: forum,
        thread: null,
        skipped: 0,
        authors: {},
        comments: [],
      };
    }
    const comments = await this.threadRepository.getLastThreadComments(
      thread.tId ?? '',
      Math.min(Math.max(limit, 1), 200),
    );
    const { items, used, skipped } = compact(comments, false, forGeolocation);
    return {
      forumId: forum,
      thread: toThreadDto(thread),
      skipped,
      authors: forGeolocation ? {} : compactAuthors(used),
      comments: items,
    };
  }
}
