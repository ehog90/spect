import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { listResult, readOnly } from '../../../common/utils/mcp-schema';
import { ChronologyCursor } from '../../../common/utils/chronology-cursor';
import * as schemas from '../dto/thread.schemas';
import {
  buildChronologyPage,
  threadStatPoints,
  toThreadCommentsPage,
  toThreadDto,
} from '../dto/thread.dto';
import { buildThreadText } from '../utils/thread-text';
import { ThreadRepositoryService } from '../services/thread-repository.service';
import { ThreadRecord } from '../types/records';

const HOUR_MS = 3_600_000;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const isBlank = (value: string | null | undefined): boolean =>
  !value || value.trim().length === 0;

@Injectable()
export class ThreadTools {
  constructor(private readonly threadRepository: ThreadRepositoryService) {}

  @Tool({
    name: 'get_last_threads',
    title: 'Get last threads',
    description:
      'Get the threads that received comments within the last hours (at most 7 days), optionally filtered by a title/slug text. Defaults to the last 24 hours.',
    inputSchema: schemas.getLastThreadsInput,
    outputSchema: schemas.getLastThreadsOutput,
    annotations: readOnly('Get last threads'),
  })
  async getLastThreads({
    hours,
    search,
    limit,
  }: z.infer<typeof schemas.getLastThreadsInput>) {
    const window = clamp(hours, 1, 168) * HOUR_MS;
    const take = clamp(limit, 1, 100);
    const threads = isBlank(search)
      ? await this.threadRepository.getLastThreads(window, take)
      : await this.threadRepository.getLastThreadsFiltered(
          window,
          search!,
          take,
        );
    return listResult(threads.map(toThreadDto));
  }

  @Tool({
    name: 'get_threads_today',
    title: 'Get threads active today',
    description:
      'Get the threads that received comments today (since 00:00 UTC), optionally filtered by a title/slug text.',
    inputSchema: schemas.getThreadsTodayInput,
    outputSchema: schemas.getThreadsTodayOutput,
    annotations: readOnly('Get threads active today'),
  })
  async getThreadsToday({
    search,
    limit,
  }: z.infer<typeof schemas.getThreadsTodayInput>) {
    const take = clamp(limit, 1, 100);
    const threads = isBlank(search)
      ? await this.threadRepository.getThreadsToday(take)
      : await this.threadRepository.getThreadsTodayFiltered(search!, take);
    return listResult(threads.map(toThreadDto));
  }

  @Tool({
    name: 'get_forum_threads',
    title: 'Get last threads of a forum',
    description:
      'Get the newest threads of one forum, regardless of age, newest first by creation time. Use get_watched_forums to find a forum ID from its name. For older threads pass the Created of the last returned thread as before.',
    inputSchema: schemas.getForumThreadsInput,
    outputSchema: schemas.getForumThreadsOutput,
    annotations: readOnly('Get last threads of a forum'),
  })
  async getForumThreads({
    forumId,
    limit,
    before,
  }: z.infer<typeof schemas.getForumThreadsInput>) {
    let cutoff: Date | null = null;
    if (!isBlank(before)) {
      const text = before!.trim();
      const hasOffset =
        /([zZ]|[+-]\d{2}:?\d{2})$/.test(text) || !text.includes('T');
      cutoff = new Date(hasOffset ? text : `${text}Z`);
      if (Number.isNaN(cutoff.getTime())) {
        throw new ArgumentError('before must be an ISO 8601 date-time.');
      }
    }
    const threads = await this.threadRepository.getLastThreadsOfForum(
      forumId,
      clamp(limit, 1, 100),
      cutoff,
    );
    return listResult(threads.map(toThreadDto));
  }

  @Tool({
    name: 'search_threads',
    title: 'Search threads by title',
    description:
      'Search all saved threads, regardless of age, by title or slug text. Use get_last_threads with search instead to limit the search to recently active threads.',
    inputSchema: schemas.searchThreadsInput,
    outputSchema: schemas.searchThreadsOutput,
    annotations: readOnly('Search threads by title'),
  })
  async searchThreads({
    searchString,
    limit,
  }: z.infer<typeof schemas.searchThreadsInput>) {
    if (isBlank(searchString)) {
      throw new ArgumentError('searchString must not be empty.');
    }
    const threads = await this.threadRepository.searchThreads(
      searchString,
      clamp(limit, 1, 100),
    );
    return listResult(threads.map(toThreadDto));
  }

  @Tool({
    name: 'get_thread_stats',
    title: 'Get thread activity',
    description:
      'Get the activity of a thread over time as 10-minute windows with comment and vote counts, oldest first. Windows without activity are omitted. Fails when the thread does not exist.',
    inputSchema: schemas.getThreadStatsInput,
    outputSchema: schemas.getThreadStatsOutput,
    annotations: readOnly('Get thread activity'),
  })
  async getThreadStats({
    threadId,
    hours,
  }: z.infer<typeof schemas.getThreadStatsInput>) {
    const thread = await this.threadRepository.getThread(threadId);
    if (!thread) {
      throw new ArgumentError(`No thread with ID ${threadId}.`);
    }
    return listResult(
      threadStatPoints(
        thread,
        new Date(Date.now() - clamp(hours, 1, 168) * HOUR_MS),
      ),
    );
  }

  @Tool({
    name: 'get_thread_comments',
    title: 'Get thread comments',
    description:
      'Get the comments of a thread page by page, newest top-level comments first, with every reply nested under its parent (flattened depth-first, see Depth and ParentDisqusId). The first page also lists all participants. Pass the returned NextCursor to fetch the next page. Fails when the thread does not exist.',
    inputSchema: schemas.getThreadCommentsInput,
    outputSchema: schemas.getThreadCommentsOutput,
    annotations: readOnly('Get thread comments'),
  })
  async getThreadComments({
    threadId,
    limit,
    cursor,
  }: z.infer<typeof schemas.getThreadCommentsInput>) {
    const after = cursor ? ChronologyCursor.tryParse(cursor) : null;
    if (cursor && !after) {
      throw new ArgumentError(
        'cursor is invalid; pass the NextCursor of the previous page.',
      );
    }
    const thread = await this.threadRepository.getThread(threadId);
    if (!thread) {
      throw new ArgumentError(`No thread with ID ${threadId}.`);
    }
    const take = clamp(limit, 1, 200);
    // One extra root tells whether another page exists without a count query.
    const rows = await this.threadRepository.getChronologyRoots(
      threadId,
      thread.t,
      after,
      take + 1,
    );
    const page = rows.slice(0, take);
    const participants = after
      ? null
      : await this.threadRepository.getParticipatedUsers(threadId, thread.t);
    const last = page.at(-1)?.comment;
    const next =
      rows.length > take && last
        ? new ChronologyCursor(
            last.time ?? new Date(-62135596800000),
            last.disqusId ?? '',
          )
        : null;
    return toThreadCommentsPage(
      thread,
      buildChronologyPage(page),
      participants,
      next,
    );
  }

  @Tool({
    name: 'get_forum_last_thread_text',
    title: 'Get the newest thread of a forum as compact text',
    description:
      'Get the whole newest thread of one forum (the most recently created, as get_forum_threads lists it) as one compact plain text, the cheapest way to read a thread: a short header, then one line per comment, "[time] author: message", oldest first, replies indented by two spaces per level under the comment they answer. No IDs or metadata per comment. ' +
      'Use this when the user asks you to analyse, summarise or quote the latest thread of a forum, for example "analyse the latest thread of Présház"; use search_forums to find the forum ID from a name (Présház is preshaz-1). ' +
      'Times are UTC. Text is null when the forum has no saved thread. Prefer it to get_forum_last_thread_comments and get_thread_comments for reading a whole thread.',
    inputSchema: schemas.getForumLastThreadTextInput,
    outputSchema: schemas.getForumLastThreadTextOutput,
    annotations: readOnly('Get the newest thread of a forum as compact text'),
  })
  async getForumLastThreadText({
    forumId,
  }: z.infer<typeof schemas.getForumLastThreadTextInput>) {
    const forum = forumId?.trim() ?? '';
    if (forum.length === 0) {
      throw new ArgumentError(
        'forumId is required: use the Disqus forum ID (search_forums finds it from a name).',
      );
    }
    const [thread] = await this.threadRepository.getLastThreadsOfForum(
      forum,
      1,
      null,
    );
    return thread
      ? this.buildText(thread)
      : { forumId: forum, threadId: null, text: null, commentCount: 0 };
  }

  @Tool({
    name: 'get_thread_text',
    title: 'Get a thread as compact text',
    description:
      'Get the whole of one thread as one compact plain text: a short header, then one line per comment, "[time] author: message", oldest first, replies indented by two spaces per level under the comment they answer. No IDs or metadata per comment. The cheapest way to read a whole thread; times are UTC. Fails when the thread does not exist. ' +
      'Use it when the user asks you to analyse, summarise or quote a thread; for the newest thread of a forum use get_forum_last_thread_text.',
    inputSchema: schemas.getThreadTextInput,
    outputSchema: schemas.getThreadTextOutput,
    annotations: readOnly('Get a thread as compact text'),
  })
  async getThreadText({
    threadId,
  }: z.infer<typeof schemas.getThreadTextInput>) {
    const thread = await this.threadRepository.getThread(threadId);
    if (!thread) {
      throw new ArgumentError(`No thread with ID ${threadId}.`);
    }
    return this.buildText(thread);
  }

  private async buildText(thread: ThreadRecord) {
    const threadId = thread.tId ?? '';
    const comments = await this.threadRepository.getCommentsForThread(
      threadId,
      thread.t,
    );
    return {
      forumId: thread.f ?? '',
      threadId: thread.tId ?? null,
      text: buildThreadText(thread, threadId, comments, new Date()),
      commentCount: comments.length,
    };
  }
}
