import { Injectable } from '@nestjs/common';
import { Prompt } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';

const isBlank = (value: string | null | undefined): boolean =>
  !value || value.trim().length === 0;

/** A prompt argument (always a string) read as an integer, with a default when it is left out. */
const intArgument = (
  value: string | undefined,
  name: string,
  fallback: number,
): number => {
  if (value === undefined || value === '') {
    return fallback;
  }
  const text = value.trim();
  if (!/^[+-]?\d+$/.test(text)) {
    throw new ArgumentError(`${name} must be an integer.`);
  }
  return Number.parseInt(text, 10);
};

/** Ready-made workflows for activity reports. */
@Injectable()
export class ActivityPrompts {
  @Prompt({
    name: 'last_active_users',
    title: 'Last active users',
    description:
      'Summarize the users who commented most recently, with their names, forums and activity.',
    argsSchema: z.object({
      forumId: z
        .string()
        .optional()
        .describe(
          'Only look at this forum (Disqus forum ID). Omit for all forums.',
        ),
      count: z
        .string()
        .optional()
        .describe('Number of users to report (default 10).'),
    }),
  })
  lastActiveUsers({
    forumId,
    count,
  }: {
    forumId?: string;
    count?: string;
  }): string {
    const users = intArgument(count, 'count', 10);
    const scope = isBlank(forumId)
      ? 'across all watched forums'
      : `in the forum '${forumId}'`;
    const forumArgument = isBlank(forumId) ? '' : ` with forumId '${forumId}'`;
    return [
      `Report the ${users} most recently active users ${scope}.`,
      '',
      `1. Call get_recent_user_activity${forumArgument} with limit ${users} to get the user IDs, their last comment time and comment count.`,
      "2. Call get_user_details for each user to resolve the name. If a custom name is set, use it as the user's name; the Disqus display name is not a former name and must not be preferred over the custom name. Mention the user's label when one is set, and flag users that have a Disqus block (DisqusBlocked).",
      '3. Call get_watched_forums once to show forum names instead of forum IDs.',
      '4. Present a table ordered by last activity, newest first, with the columns: name, user ID, forum, last comment time, comment count.',
      '',
      'Only report what the tools return; do not guess missing values.',
    ].join('\n');
  }

  @Prompt({
    name: 'last_active_threads',
    title: 'Last active threads',
    description:
      'Summarize the threads that received comments most recently, with their forums and activity.',
    argsSchema: z.object({
      hours: z
        .string()
        .optional()
        .describe('Look back this many hours (1-168, default 24).'),
      count: z
        .string()
        .optional()
        .describe('Number of threads to report (default 10).'),
      search: z
        .string()
        .optional()
        .describe('Optional text to match against the thread title or slug.'),
    }),
  })
  lastActiveThreads({
    hours,
    count,
    search,
  }: {
    hours?: string;
    count?: string;
    search?: string;
  }): string {
    const window = intArgument(hours, 'hours', 24);
    const threads = intArgument(count, 'count', 10);
    const searchArgument = isBlank(search) ? '' : ` and search '${search}'`;
    const searchScope = isBlank(search) ? '' : ` matching '${search}'`;
    return [
      `Report the ${threads} most recently active threads${searchScope} from the last ${window} hours.`,
      '',
      `1. Call get_last_threads with hours ${window}, limit ${threads}${searchArgument}.`,
      '2. Call get_watched_forums once to show forum names instead of forum IDs.',
      '3. For the two or three most active threads, call get_thread_stats with the same hours to describe how the activity developed (for example a burst of comments or steady discussion).',
      '4. Present a table ordered by last activity, newest first, with the columns: title, forum, last comment time, total comment count, thread link. Follow it with a short note on the most active threads.',
      '',
      'Only report what the tools return; do not guess missing values.',
    ].join('\n');
  }
}
