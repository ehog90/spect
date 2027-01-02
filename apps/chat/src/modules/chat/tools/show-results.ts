import {
  cleanIds,
  CommentTextQuery,
  type CommentTextQueryNode,
  QueryJsonError,
  readQueryNode,
  tryResolveQuery,
} from '@ehog90/spect-common';

import {
  clamp,
  isObject,
  propertyText,
  tryInt32,
} from '../../../common/utils/json-input';
import {
  BACKFILL_OPTIONS,
  type BackfillChoiceBlock,
  type CommentSearchBlock,
  DISQUS_BLOCK_OPTIONS,
  type DisqusBlockChoiceBlock,
  type ForumActivityBlock,
  type HeatmapBlock,
  MAX_USER_CHOICE_OPTIONS,
  type PlacesMapBlock,
  type SlidingWordCloudBlock,
  type UserImagesBlock,
  type WordCloudBlock,
} from '../../responses/dto/chat-response.dto';
import type { UserChoiceRequest } from '../../responses/utils/entity-selection';

/** The readers of the `show_results` arguments and of the search tools Claude calls. */

export const MAX_FORUM_ACTIVITY_DAYS = 7;
export const MAX_BACKFILL_HOURS = 8760;
export const DEFAULT_USER_IMAGES_LIMIT = 12;

type Input = Record<string, unknown>;

const arrayOf = (input: Input, name: string): unknown[] | null =>
  Object.hasOwn(input, name) && Array.isArray(input[name]) ? input[name] : null;

/** The scalar items of an ID list, as text, at most 50. */
export const readIds = (input: Input, name: string): string[] =>
  (arrayOf(input, name) ?? [])
    .filter((item) => typeof item === 'string' || typeof item === 'number')
    .map((item) => String(item))
    .slice(0, 50);

/** The user ID of an item: a non-empty string or number. */
const userIdOf = (item: unknown): string | null =>
  isObject(item) &&
  (typeof item.userId === 'string' || typeof item.userId === 'number')
    ? String(item.userId).trim() || null
    : null;

const intProperty = (
  item: Record<string, unknown>,
  name: string,
): number | null => (Object.hasOwn(item, name) ? tryInt32(item[name]) : null);

/** Merge inflected Hungarian forms unless `hungarianStem` is exactly false. */
const stemOf = (item: Record<string, unknown>): boolean =>
  item.hungarianStem !== false;

export const readWordClouds = (input: Input): WordCloudBlock[] => {
  const blocks: WordCloudBlock[] = [];
  for (const item of (arrayOf(input, 'wordClouds') ?? []).slice(0, 10)) {
    const id = userIdOf(item);
    if (!isObject(item) || id === null) {
      continue;
    }
    const days = intProperty(item, 'days');
    blocks.push({
      userId: id,
      days: days === null ? null : clamp(days, 1, 365),
      hungarianStem: stemOf(item),
    });
  }
  return blocks;
};

export const readSlidingWordClouds = (
  input: Input,
): SlidingWordCloudBlock[] => {
  const blocks: SlidingWordCloudBlock[] = [];
  for (const item of (arrayOf(input, 'slidingWordClouds') ?? []).slice(0, 10)) {
    const id = userIdOf(item);
    if (!isObject(item) || id === null) {
      continue;
    }
    const parsedDays = intProperty(item, 'days');
    const days = parsedDays === null ? null : clamp(parsedDays, 1, 365);
    // The API allows days + maxOffsetDays <= 365, so the offset is capped by the window actually used.
    const parsedOffset = intProperty(item, 'maxOffsetDays');
    const maxOffsetDays =
      parsedOffset === null ? null : clamp(parsedOffset, 0, 365 - (days ?? 5));
    blocks.push({
      userId: id,
      days,
      maxOffsetDays,
      hungarianStem: stemOf(item),
    });
  }
  return blocks;
};

export const readUserImages = (input: Input): UserImagesBlock[] => {
  const blocks: UserImagesBlock[] = [];
  for (const item of (arrayOf(input, 'userImages') ?? []).slice(0, 10)) {
    const userId = propertyText(item, 'userId');
    if (!isObject(item) || userId === null) {
      continue;
    }
    const limit = intProperty(item, 'limit');
    const kind = propertyText(item, 'kind')?.toLowerCase();
    blocks.push({
      userId,
      limit: limit === null ? DEFAULT_USER_IMAGES_LIMIT : clamp(limit, 1, 200),
      imageKind:
        kind === 'static' ? 'STATIC' : kind === 'animated' ? 'ANIMATED' : 'ALL',
      forumId: propertyText(item, 'forumId'),
    });
  }
  return blocks;
};

export const readForumActivities = (input: Input): ForumActivityBlock[] => {
  const blocks: ForumActivityBlock[] = [];
  for (const item of (arrayOf(input, 'forumActivities') ?? []).slice(0, 10)) {
    const forumId = propertyText(item, 'forumId');
    if (!isObject(item) || forumId === null) {
      continue;
    }
    // Whole days, at most a week; one day when none is given.
    const days = intProperty(item, 'days');
    blocks.push({
      forumId,
      days: days === null ? 1 : clamp(days, 1, MAX_FORUM_ACTIVITY_DAYS),
    });
  }
  return blocks;
};

/** The `backfillChoice` object of `show_results`; null when it was not given. */
export const readBackfillChoice = (
  input: Input,
): BackfillChoiceBlock | null => {
  const value = Object.hasOwn(input, 'backfillChoice')
    ? input.backfillChoice
    : undefined;
  if (!isObject(value)) {
    return null;
  }
  const hours = intProperty(value, 'hours');
  return {
    hours: hours === null ? null : clamp(hours, 1, MAX_BACKFILL_HOURS),
    options: [...BACKFILL_OPTIONS],
  };
};

/**
 * The places map of a `build_places_map` result (the MCP tool's normalised map); null when the result is not one.
 * Only one source is kept, in the tool's order: thread, user, then the forums of a period.
 */
export const readPlacesMap = (json: unknown): PlacesMapBlock | null => {
  if (!isObject(json)) {
    return null;
  }
  const threadId = propertyText(json, 'threadId');
  const userId = propertyText(json, 'userId');
  const limit = intProperty(json, 'limit');
  const minZoom = clamp(intProperty(json, 'minZoom') ?? 0, 0, 18);
  if (threadId !== null) {
    return {
      threadId,
      userId: null,
      forumIds: [],
      lastHours: null,
      limit: null,
      minZoom,
    };
  }
  if (userId !== null) {
    return {
      threadId: null,
      userId,
      forumIds: [],
      lastHours: null,
      limit,
      minZoom,
    };
  }
  const lastHours = intProperty(json, 'lastHours');
  if (lastHours === null) {
    return null;
  }
  const forumIds = (Array.isArray(json.forumIds) ? json.forumIds : [])
    .map((id) => (typeof id === 'string' ? id.trim() : ''))
    .filter((id, i, all) => id.length > 0 && all.indexOf(id) === i);
  return { threadId: null, userId: null, forumIds, lastHours, limit, minZoom };
};

/** The `disqusBlockChoice` object of `show_results`; null when it was not given or has no user ID. */
export const readDisqusBlockChoice = (
  input: Input,
): DisqusBlockChoiceBlock | null => {
  const value = Object.hasOwn(input, 'disqusBlockChoice')
    ? input.disqusBlockChoice
    : undefined;
  if (!isObject(value) || typeof value.userId !== 'string') {
    return null;
  }
  const userId = value.userId.trim();
  return userId.length === 0
    ? null
    : { userId, options: [...DISQUS_BLOCK_OPTIONS] };
};

/**
 * The `userChoices` of `show_results`: each name with its candidate user IDs (trimmed, distinct, at most 10).
 * Entries without a name or without an ID are skipped.
 */
export const readUserChoices = (input: Input): UserChoiceRequest[] => {
  const choices: UserChoiceRequest[] = [];
  for (const item of arrayOf(input, 'userChoices') ?? []) {
    if (
      !isObject(item) ||
      typeof item.query !== 'string' ||
      !Array.isArray(item.userIds)
    ) {
      continue;
    }
    const query = item.query.trim();
    if (query.length === 0) {
      continue;
    }
    const userIds: string[] = [];
    for (const value of item.userIds) {
      const id =
        typeof value === 'string' || typeof value === 'number'
          ? String(value).trim()
          : '';
      if (id.length > 0 && !userIds.includes(id)) {
        userIds.push(id);
      }
    }
    if (userIds.length > 0) {
      choices.push({
        query,
        userIds: userIds.slice(0, MAX_USER_CHOICE_OPTIONS),
      });
    }
  }
  return choices;
};

export const readHeatmaps = (input: Input): HeatmapBlock[] => {
  const blocks: HeatmapBlock[] = [];
  for (const item of (arrayOf(input, 'heatmaps') ?? []).slice(0, 10)) {
    if (!isObject(item)) {
      continue;
    }
    const userId = propertyText(item, 'userId');
    const label = propertyText(item, 'label');
    // Exactly one of the two: a user's heatmap or a label's merged heatmap.
    if ((userId === null) !== (label === null)) {
      blocks.push({ userId, label });
    }
  }
  return blocks;
};

export const isTrue = (input: Input, name: string): boolean =>
  Object.hasOwn(input, name) && input[name] === true;

/**
 * Builds the block from the `build_comment_search` or `build_regoring_search` arguments Claude gave, validated and
 * normalised with the same CommentTextQuery rules as the MCP server and the API (IDs trimmed and distinct, limit
 * 1-100, default 20). An error message when the arguments are invalid.
 */
export const readSearchCriteria = (
  input: Input,
): { search: CommentSearchBlock } | { error: string } => {
  const list = (name: string): string[] =>
    cleanIds(
      (arrayOf(input, name) ?? [])
        .filter((item) => typeof item === 'string' || typeof item === 'number')
        .map((item) => String(item)),
      20,
    );
  const userIds = list('userIds');
  const forumIds = list('forumIds');
  let textQuery: CommentTextQuery | undefined;
  if (Object.hasOwn(input, 'query') && input.query !== null) {
    let node: CommentTextQueryNode | null;
    try {
      node = readQueryNode(input.query);
    } catch (error) {
      if (!(error instanceof QueryJsonError)) {
        throw error;
      }
      node = null;
    }
    if (node === null) {
      return {
        error:
          'query must be an object with exactly one of contains, not, and, or.',
      };
    }
    // The same rules as the API and the MCP server; an empty query ({} or an empty and / or) is no condition.
    const resolved = tryResolveQuery(
      node,
      false,
      userIds.length > 0 || forumIds.length > 0,
    );
    if (resolved.error !== null) {
      return { error: resolved.error };
    }
    textQuery = resolved.textQuery ?? undefined;
  }
  // Without any criterion the client lists the newest comments of all forums.
  const limit = tryInt32(input.limit);
  return {
    search: {
      query: textQuery?.normalized ?? null,
      userIds,
      forumIds,
      limit: limit === null ? 20 : clamp(limit, 1, 100),
    },
  };
};

export const describeSearch = (search: CommentSearchBlock): string => {
  const parts: string[] = [];
  if (search.query !== null) {
    const created = CommentTextQuery.tryCreate(search.query);
    if (created.query) {
      parts.push(`text ${created.query.description}`);
    }
  }
  if (search.userIds.length > 0) {
    parts.push(`users ${search.userIds.join(', ')}`);
  }
  if (search.forumIds.length > 0) {
    parts.push(`forums ${search.forumIds.join(', ')}`);
  }
  if (parts.length === 0) {
    parts.push('all forums, no text condition');
  }
  parts.push(`newest ${search.limit} first`);
  return parts.join('; ');
};
