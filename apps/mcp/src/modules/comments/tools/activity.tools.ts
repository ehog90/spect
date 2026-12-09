import type { Comment } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { listOf, listResult, readOnly } from '../../../common/utils/mcp-schema';
import { CommentRepositoryService } from '../services/comment-repository.service';
import { ForumUserActivity } from '../dto/comment.dto';
import { clamp } from '../utils/comment-search';

type UserEntry = { userId: string | null; lastTime: Date; count: number };
type ForumEntry = { forumId: string | null; activity: UserEntry[] };

/** Groups comments (newest first) by forum and then by author, most recently active first. */
export const recentActivityEntries = (comments: Comment[]): ForumEntry[] => {
  const byForum = groupBy(comments, (comment) => comment.forum ?? null);
  return [...byForum].map(([forumId, forumComments]) => {
    const byUser = groupBy(
      forumComments,
      (comment) => comment.comment?.author?.userId ?? null,
    );
    const activity = [...byUser]
      .map(([userId, userComments]) => ({
        userId,
        // The first of the latest (MaxBy).
        lastTime:
          userComments.reduce<Date | null>((latest, comment) => {
            const time = new Date(comment.comment.time);
            return latest === null || time > latest ? time : latest;
          }, null) ?? new Date(-62135596800000),
        count: userComments.length,
      }))
      .sort((a, b) => b.lastTime.getTime() - a.lastTime.getTime());
    return { forumId, activity };
  });
};

const groupBy = <T, K>(items: T[], key: (item: T) => K): Map<K, T[]> => {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) {
      group.push(item);
    } else {
      groups.set(k, [item]);
    }
  }
  return groups;
};

@Injectable()
export class ActivityTools {
  constructor(private readonly commentRepository: CommentRepositoryService) {}

  @Tool({
    name: 'get_recent_user_activity',
    title: 'Get recently active users',
    description:
      'Get the users who recently commented, grouped by forum, most recently active first. Derived from the latest ingested comments. Returns user IDs only; use get_user_details for names.',
    inputSchema: z.object({
      forumId: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Only return this forum (Disqus forum ID). Omit for all forums.',
        ),
      limit: z
        .number()
        .int()
        .default(20)
        .describe('Maximum number of users per forum (1-200, default 20).'),
    }),
    outputSchema: listOf(ForumUserActivity),
    annotations: readOnly('Get recently active users'),
  })
  async getRecentUserActivity({
    forumId,
    limit,
  }: {
    forumId: string | null;
    limit: number;
  }) {
    const activity = recentActivityEntries(
      await this.commentRepository.getRecentComments(),
    );
    const take = clamp(limit, 1, 200);
    const wanted = forumId?.trim() ? forumId.toLowerCase() : null;
    return listResult(
      activity
        .filter(
          (entry) => wanted === null || entry.forumId?.toLowerCase() === wanted,
        )
        .map((entry) => ({
          forumId: entry.forumId,
          users: [...entry.activity]
            .sort((a, b) => b.lastTime.getTime() - a.lastTime.getTime())
            .slice(0, take)
            .map((user) => ({
              userId: user.userId,
              lastCommentTime: user.lastTime.toISOString(),
              commentCount: user.count,
            })),
        })),
    );
  }
}
