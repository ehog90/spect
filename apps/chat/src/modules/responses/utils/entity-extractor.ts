import { isObject } from '../../../common/utils/json-input';
import { MIN_DATE } from '../../../common/utils/dotnet-json';
import {
  KnownEntities,
  SavedThread,
  type ThreadDate,
} from '../types/saved-thread';

/**
 * Collects the threads found in MCP tool results, so they can be attached to an answer although the Spect API has no
 * route to load one by ID.
 *
 * Thread objects of the MCP tools (ThreadDto) replace what is already known. Comments (CommentDto) only name their
 * thread, so they add a thread with ID, title, link and forum when nothing better is known yet.
 */
export const collectEntities = (
  toolResult: unknown,
  known: KnownEntities,
): void => {
  if (Array.isArray(toolResult)) {
    for (const item of toolResult) {
      collectEntities(item, known);
    }
    return;
  }
  if (!isObject(toolResult)) {
    return;
  }
  const thread = tryReadThread(toolResult);
  if (thread) {
    known.threads.set(thread.threadId, thread);
  } else {
    const commentThread = tryReadCommentThread(toolResult);
    if (commentThread && !known.threads.has(commentThread.threadId)) {
      known.threads.set(commentThread.threadId, commentThread);
    }
  }
  for (const value of Object.values(toolResult)) {
    collectEntities(value, known);
  }
};

const tryReadThread = (
  element: Record<string, unknown>,
): SavedThread | null => {
  const threadId = getString(element, 'threadId');
  if (
    threadId === null ||
    !has(element, 'lastPush') ||
    !has(element, 'title')
  ) {
    return null;
  }
  const title = getString(element, 'title');
  const count = get(element, 'commentCount');
  return new SavedThread({
    threadId,
    title,
    cleanTitle: title,
    link: getString(element, 'link'),
    forumId: getString(element, 'forumId'),
    slug: getString(element, 'slug'),
    created: getDate(element, 'created'),
    lastPush: getDate(element, 'lastPush'),
    commentCount:
      typeof count === 'number' && Number.isInteger(count) ? count : 0,
  });
};

const tryReadCommentThread = (
  element: Record<string, unknown>,
): SavedThread | null => {
  const threadId = getString(element, 'threadId');
  if (threadId === null || !has(element, 'threadName')) {
    return null;
  }
  const title = getString(element, 'threadName');
  return new SavedThread({
    threadId,
    title,
    cleanTitle: title,
    link: getString(element, 'threadLink'),
    forumId: getString(element, 'forumId'),
  });
};

/** The first property whose name matches case-insensitively. */
const get = (element: Record<string, unknown>, name: string): unknown => {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(element)) {
    if (key.toLowerCase() === lower) {
      return value;
    }
  }
  return undefined;
};

const has = (element: Record<string, unknown>, name: string): boolean =>
  get(element, name) !== undefined;

const getString = (
  element: Record<string, unknown>,
  name: string,
): string | null => {
  const value = get(element, name);
  return typeof value === 'string' ? value : null;
};

const ISO_DATE =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?(Z|[+-]\d{2}:\d{2})?$/;

/**
 * `JsonElement.TryGetDateTime`: an ISO 8601 date. A value with a zone is a UTC `DateTime` (written back with Z), one
 * without keeps its clock time and no zone; anything else is `default(DateTime)`.
 */
const getDate = (
  element: Record<string, unknown>,
  name: string,
): ThreadDate => {
  const value = get(element, name);
  if (typeof value !== 'string' || !ISO_DATE.test(value)) {
    return { value: MIN_DATE, utc: false };
  }
  const zoned = /(Z|[+-]\d{2}:\d{2})$/.test(value);
  const date = new Date(
    zoned ? value : value.length === 10 ? `${value}T00:00:00Z` : `${value}Z`,
  );
  return Number.isNaN(date.getTime())
    ? { value: MIN_DATE, utc: false }
    : { value: date, utc: zoned };
};
