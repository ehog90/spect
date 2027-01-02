import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { readOnly } from '../../../common/utils/mcp-schema';
import { clamp, stringListParam } from '../utils/comment-search';

/** The limits of the backend's places endpoints (`/api/comments/places`, `/api/comments/by-user/{id}/places`). */
export const MAX_PLACES_HOURS = 31 * 24;
export const DEFAULT_PLACES_HOURS = 24;
export const MAX_FORUM_PLACES = 2000;
export const DEFAULT_FORUM_PLACES = 1000;
export const MAX_USER_PLACES = 500;
export const DEFAULT_USER_PLACES = 50;

/**
 * A map of the places found in comments, which the client loads and draws. Exactly one source is used: a thread,
 * else a user, else the forums of a period (no forum: every forum).
 */
export const PlacesMap = z
  .object({
    threadId: z
      .string()
      .nullable()
      .describe(
        'The places of this thread; null when the map is not of a thread.',
      ),
    userId: z
      .string()
      .nullable()
      .describe(
        "The places of this user's newest comments; null when not of a user.",
      ),
    forumIds: z
      .array(z.string())
      .describe(
        'The places of these forums in the period; empty: every forum (or a thread or user map).',
      ),
    lastHours: z
      .number()
      .int()
      .nullable()
      .describe(
        'Period of a forum map in hours; null for a thread or user map.',
      ),
    limit: z
      .number()
      .int()
      .nullable()
      .describe(
        'Most comments with a place the client loads; null for a thread map (all of them).',
      ),
  })
  .describe('A places map the client loads and draws.');

export type PlacesMap = z.infer<typeof PlacesMap>;

type BuildArgs = {
  threadId: string | null;
  userId: string | null;
  forumIds: (string | null)[] | null;
  lastHours: number | null;
  limit: number | null;
};

const text = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed.length === 0 ? null : trimmed;
};

/** Normalises the arguments into the one source the map uses; the fields the source does not use are cleared. */
export const buildPlacesMap = ({
  threadId,
  userId,
  forumIds,
  lastHours,
  limit,
}: BuildArgs): PlacesMap => {
  const thread = text(threadId);
  if (thread !== null) {
    return {
      threadId: thread,
      userId: null,
      forumIds: [],
      lastHours: null,
      limit: null,
    };
  }
  const user = text(userId);
  if (user !== null) {
    return {
      threadId: null,
      userId: user,
      forumIds: [],
      lastHours: null,
      limit: clamp(
        Math.round(limit ?? DEFAULT_USER_PLACES),
        1,
        MAX_USER_PLACES,
      ),
    };
  }
  if (lastHours != null && !Number.isFinite(lastHours)) {
    throw new ArgumentError(
      `lastHours must be a number of hours, 1-${MAX_PLACES_HOURS}.`,
    );
  }
  return {
    threadId: null,
    userId: null,
    forumIds: [
      ...new Set(
        (forumIds ?? []).map(text).filter((id): id is string => id !== null),
      ),
    ],
    lastHours: clamp(
      Math.round(lastHours ?? DEFAULT_PLACES_HOURS),
      1,
      MAX_PLACES_HOURS,
    ),
    limit: clamp(
      Math.round(limit ?? DEFAULT_FORUM_PLACES),
      1,
      MAX_FORUM_PLACES,
    ),
  };
};

@Injectable()
export class PlacesMapTools {
  @Tool({
    name: 'build_places_map',
    title: 'Build a places map for the client',
    description:
      'Build a map of the places named in comments, which the client loads and draws. The places were found and geocoded ahead of time ' +
      'when the comments arrived, so nothing is searched or geocoded now, and you do not see the places or the comments. ' +
      'Use it for every request about where comments or users are, were or went: a map, háromszögelés, triangulation, geolocation ' +
      '(geolokáció, helymeghatározás) and the like. Give one source: threadId for the places of a thread (the newest thread of a ' +
      "forum comes from get_forum_threads), userId for the places of a user's newest comments, or forumIds and lastHours for the " +
      'places of forums in a period (no forum: every forum). Do not read comments to find places yourself. ' +
      'It cannot find an arbitrary place by name ("Hol van Sal Rei?"): answer those in words. Returns the normalised map.',
    inputSchema: z.object({
      threadId: z
        .string()
        .nullable()
        .default(null)
        .describe(
          'Disqus thread ID (ThreadId): the places of this thread. Takes precedence over the others.',
        ),
      userId: z
        .string()
        .nullable()
        .default(null)
        .describe(
          "Disqus user ID: the places of the user's newest comments. Use search_users to find it from a name.",
        ),
      forumIds: stringListParam(
        'Disqus forum IDs (search_forums finds them from a name): the places of these forums in the period. Omit for every forum.',
      ),
      lastHours: z
        .number()
        .nullable()
        .default(null)
        .describe(
          `Period of a forum map in hours, 1-${MAX_PLACES_HOURS} (default ${DEFAULT_PLACES_HOURS}).`,
        ),
      limit: z
        .number()
        .int()
        .nullable()
        .default(null)
        .describe(
          `Most comments with a place to load: for a user 1-${MAX_USER_PLACES} (default ${DEFAULT_USER_PLACES}), ` +
            `for forums 1-${MAX_FORUM_PLACES} (default ${DEFAULT_FORUM_PLACES}). A thread map has all of its places.`,
        ),
    }),
    outputSchema: PlacesMap,
    annotations: readOnly('Build a places map for the client'),
  })
  buildPlacesMap(args: BuildArgs): PlacesMap {
    return buildPlacesMap(args);
  }
}
