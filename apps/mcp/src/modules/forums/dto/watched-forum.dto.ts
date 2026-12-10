import type { WatchedForum } from '@ehog90/spect-entities';
import * as z from 'zod';

export const WatchedForumDto = z
  .object({
    disqusId: z
      .string()
      .nullable()
      .describe(
        'Disqus forum ID (short name). It is the ForumId of comments and threads from the other tools.',
      ),
    name: z.string().nullable().describe('Display name of the forum.'),
    deactivated: z
      .boolean()
      .describe(
        'True when ingestion is paused for the forum, so no new comments are collected. False while it is actively ingested.',
      ),
  })
  .describe('A Disqus forum (site) watched by Spect.');

export type WatchedForumDto = z.infer<typeof WatchedForumDto>;

export const toWatchedForumDto = (forum: WatchedForum): WatchedForumDto => ({
  disqusId: forum.disqusId ?? null,
  name: forum.name ?? null,
  deactivated: forum.deactivated ?? false,
});
