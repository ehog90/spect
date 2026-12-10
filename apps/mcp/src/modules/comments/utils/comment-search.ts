import {
  type CommentTextQueryNode,
  type ResolvedSearch,
  tryResolveSearch,
} from '@ehog90/spect-common';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { CommentTextQueryNodeSchema } from '../dto/comment-text-query.schema';

/** How the text query object works; shared by the comment search tools. */
export const QUERY_SYNTAX =
  'The text query is an object with exactly one of: contains (a plain text that must appear anywhere in the ' +
  'comment, case-insensitively, also inside a longer word, so a word stem matches its inflected forms; it is ' +
  'not an exact match and never a regular expression), not (a node the comment must not match), and (nodes it must all match), or (nodes of which it ' +
  'must match at least one). Nodes nest freely. A single contains is a complete query: {"contains":"adó"}. ' +
  'Examples: comments with adó or járulék but without nyugdíj: ' +
  '{"and":[{"or":[{"contains":"adó"},{"contains":"járulék"}]},{"not":{"contains":"nyugdíj"}}]}. ' +
  'A query of exclusions only (for example {"not":{"contains":"autó"}}) needs userIds or forumIds. ' +
  'At most 20 different terms, nested at most 6 levels; each term has 2-100 characters. ' +
  'The query is validated and normalised (lower-case terms, NOT pushed down to the terms, nested groups ' +
  'flattened, duplicates removed) before the database is queried.';

/** An optional text query parameter. */
export const queryParam = (description: string) =>
  CommentTextQueryNodeSchema.nullable().default(null).describe(description);

/** An optional list of IDs or texts. */
export const stringListParam = (description: string) =>
  z.array(z.string().nullable()).nullable().default(null).describe(description);

/**
 * Normalises the search criteria before the database is queried: the text expression (or the older `texts` list)
 * becomes a query, and IDs are trimmed and made distinct. An empty query and no other criterion is valid: the
 * search lists the newest comments of all forums.
 */
export const resolveCriteria = (
  query: CommentTextQueryNode | null,
  texts: (string | null)[] | null,
  matchAll: boolean,
  userIds: (string | null)[] | null,
  forumIds: (string | null)[] | null,
): ResolvedSearch => {
  // The rules are shared with the REST API and the chat, for comments and regorings alike.
  const { resolved, error } = tryResolveSearch(
    query,
    texts,
    matchAll,
    userIds,
    forumIds,
  );
  if (resolved === null) {
    throw new ArgumentError(error);
  }
  return resolved;
};

/** `Math.Clamp` of .NET. */
export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);
