import {
  CommentTextQuery,
  type CommentTextQueryNode,
} from './comment-text-query';

export const INVALID_QUERY_JSON =
  'query must be a JSON object: {"contains":"…"}, {"not":…}, {"and":[…]} or {"or":[…]}.';

/** A resolved search; `textQuery` is null when there is no text condition. */
export type ResolvedSearch = {
  textQuery: CommentTextQuery | null;
  userIds: string[];
  forumIds: string[];
};

/** Trims the values, drops the blank ones and makes them distinct (order kept). */
export const cleanIds = (
  values: (string | null | undefined)[] | null | undefined,
  max?: number,
): string[] => {
  const cleaned = [
    ...new Set(
      (values ?? [])
        .filter(
          (value): value is string =>
            typeof value === 'string' && value.trim().length > 0,
        )
        .map((value) => value.trim()),
    ),
  ];
  return max === undefined ? cleaned : cleaned.slice(0, max);
};

/** Reads the JSON `query` parameter; a blank value is no query (null node). */
export const tryParseQuery = (
  json: string | null | undefined,
): { node: CommentTextQueryNode | null; error: string | null } => {
  if (!json || json.trim().length === 0) {
    return { node: null, error: null };
  }
  try {
    const node: unknown = JSON.parse(json);
    if (node !== null && (typeof node !== 'object' || Array.isArray(node))) {
      return { node: null, error: INVALID_QUERY_JSON };
    }
    return { node: node as CommentTextQueryNode | null, error: null };
  } catch {
    return { node: null, error: INVALID_QUERY_JSON };
  }
};

/**
 * Validates and normalises the text query object. An empty query (null, `{}`, an empty `and` / `or`) is no text
 * condition: the query is null and it succeeds.
 */
export const tryResolveQuery = (
  node: CommentTextQueryNode | null | undefined,
  otherTextsGiven: boolean,
  hasAuthorsOrForums: boolean,
): { textQuery: CommentTextQuery | null; error: string | null } => {
  if (CommentTextQuery.isEmpty(node)) {
    return { textQuery: null, error: null };
  }
  if (otherTextsGiven) {
    return { textQuery: null, error: 'Use either query or texts, not both.' };
  }
  const created = CommentTextQuery.tryCreateForSearch(node, hasAuthorsOrForums);
  return { textQuery: created.query, error: created.error };
};

/**
 * The criteria of a comment or regoring search, resolved the same way for every caller: the text query object, or
 * the older plain `texts` list (combined with `matchAll`), and the author and forum IDs. A search without any
 * criterion is valid: it lists the newest comments (or regorings).
 */
export const tryResolveSearch = (
  query: CommentTextQueryNode | null | undefined,
  texts: (string | null)[] | null | undefined,
  matchAll: boolean,
  userIds: (string | null)[] | null | undefined,
  forumIds: (string | null)[] | null | undefined,
):
  | { resolved: ResolvedSearch; error: null }
  | { resolved: null; error: string } => {
  const textList = cleanIds(texts);
  const userList = cleanIds(userIds);
  const forumList = cleanIds(forumIds);
  let textQuery: CommentTextQuery | null = null;
  let error: string | null = null;
  if (!CommentTextQuery.isEmpty(query)) {
    ({ textQuery, error } = tryResolveQuery(
      query,
      textList.length > 0,
      userList.length > 0 || forumList.length > 0,
    ));
  } else if (textList.length > 0) {
    ({ query: textQuery, error } = CommentTextQuery.tryFromTexts(
      textList,
      matchAll,
    ));
  }
  return error === null
    ? {
        resolved: { textQuery, userIds: userList, forumIds: forumList },
        error: null,
      }
    : { resolved: null, error };
};
