import type { CallToolResult } from '@modelcontextprotocol/client';

import {
  dotnetJson,
  roundTripDateTimeOffset,
} from '../../../common/utils/dotnet-json';
import {
  clamp,
  isObject,
  scalarText,
  tryInt32,
} from '../../../common/utils/json-input';
import { firstText } from '../../mcp/services/spect-mcp-tools.service';
import { DateTimeOffsetValue } from '../../responses/dto/chat-response.dto';
import type { EntitySelection } from '../../responses/utils/entity-selection';
import {
  type Instant,
  resolveTimeRange,
  TimeRangeError,
} from '../utils/time-range';

/**
 * MCP tools that, without `process`, are not called: their arguments become a vote block (user votes, received
 * votes, vote balance) and the client loads the votes. With `process` they run, and Claude also gets the statistics.
 */
export const GET_USER_VOTES = 'get_user_votes';
export const GET_USER_VOTES_RECEIVED = 'get_user_votes_received';
export const GET_USER_VOTE_BALANCE = 'get_user_vote_balance';

export const isVoteTool = (name: string): boolean =>
  name === GET_USER_VOTES ||
  name === GET_USER_VOTES_RECEIVED ||
  name === GET_USER_VOTE_BALANCE;

const DEFAULT_USER_VOTES_LIMIT = 50;

/** The validated arguments of a vote tool. */
export type VoteQuery = {
  userId: string;
  vote: string;
  from: Instant;
  to: Instant;
  lastHours: number | null;
  limit: number;
};

/** The vote filter: `all` (or empty) = all, `up`, `down`; null for anything else. */
const parseVoteFilter = (vote: string | null): string | null => {
  switch ((vote ?? 'all').trim().toLowerCase()) {
    case 'all':
    case '':
      return 'all';
    case 'up':
      return 'up';
    case 'down':
      return 'down';
    default:
      return null;
  }
};

/**
 * The arguments of a vote tool, with the same rules as the MCP tools and the API (the window is fixed now, so the
 * stored answer shows the same period later). An error message when they are invalid.
 */
export const readVoteQuery = (
  input: Record<string, unknown>,
): { query: VoteQuery } | { error: string } => {
  const userId = Object.hasOwn(input, 'userId')
    ? scalarText(input.userId)
    : null;
  if (userId === null) {
    return {
      error:
        'userId is required: use the Disqus user ID (search_users finds it from a name).',
    };
  }
  const vote = parseVoteFilter(
    typeof input.vote === 'string' ? input.vote : null,
  );
  if (vote === null) {
    return { error: 'vote must be all, up or down.' };
  }
  const lastHours =
    typeof input.lastHours === 'number' ? input.lastHours : null;
  const from = Object.hasOwn(input, 'from') ? scalarText(input.from) : null;
  const to = Object.hasOwn(input, 'to') ? scalarText(input.to) : null;
  let range: { from: Instant; to: Instant };
  try {
    range = resolveTimeRange(lastHours, from, to);
  } catch (error) {
    if (error instanceof TimeRangeError) {
      return { error: error.message };
    }
    throw error;
  }
  const parsedLimit = tryInt32(input.limit);
  return {
    query: {
      userId,
      vote,
      from: range.from,
      to: range.to,
      lastHours: from === null && to === null ? (lastHours ?? 24) : null,
      limit:
        parsedLimit === null
          ? DEFAULT_USER_VOTES_LIMIT
          : clamp(parsedLimit, 0, 200),
    },
  };
};

const offsetValue = (instant: Instant) =>
  new DateTimeOffsetValue(instant.date, instant.offsetMinutes);
const roundTrip = (instant: Instant) =>
  roundTripDateTimeOffset(instant.date, instant.offsetMinutes);

/** Adds the block of a vote tool call; returns what Claude gets without `process`. */
export const attachVoteBlock = (
  toolName: string,
  query: VoteQuery,
  selection: EntitySelection,
): string => {
  const kind =
    query.vote === 'up'
      ? 'upvotes'
      : query.vote === 'down'
        ? 'downvotes'
        : 'upvotes and downvotes';
  const from = roundTrip(query.from);
  const to = roundTrip(query.to);
  let shown: string;
  switch (toolName) {
    case GET_USER_VOTES_RECEIVED:
      selection.addUserVotesReceived({
        userId: query.userId,
        vote: query.vote,
        from: offsetValue(query.from),
        to: offsetValue(query.to),
        lastHours: query.lastHours,
        limit: query.limit,
      });
      shown =
        `the ${kind} the comments of user ${query.userId} posted from ${from} to ` +
        `${to} received, with the statistics (the voters) and the voted comments`;
      break;
    case GET_USER_VOTE_BALANCE:
      selection.addUserVoteBalance({
        userId: query.userId,
        vote: query.vote,
        from: offsetValue(query.from),
        to: offsetValue(query.to),
        lastHours: query.lastHours,
      });
      shown =
        `the ${kind} user ${query.userId} gave and received on comments posted from ` +
        `${from} to ${to}, side by side, with the users on the other end`;
      break;
    default:
      selection.addUserVotes({
        userId: query.userId,
        vote: query.vote,
        from: offsetValue(query.from),
        to: offsetValue(query.to),
        lastHours: query.lastHours,
        limit: query.limit,
      });
      shown =
        `the ${kind} of user ${query.userId} on comments posted from ${from} to ` +
        `${to}, with the statistics and the voted comments`;
      break;
  }
  return (
    `Attached: the client loads and shows ${shown}. You do not see them, so do not give numbers or ` +
    'describe them; say in one sentence what is shown.'
  );
};

/** The result of a vote tool (with `process`) without the comment list. */
export const describeUserVotes = (result: CallToolResult): string => {
  let statistics: Record<string, unknown>;
  if (result.structuredContent !== undefined) {
    statistics = isObject(result.structuredContent)
      ? { ...result.structuredContent }
      : {};
  } else {
    try {
      const parsed: unknown = JSON.parse(firstText(result.content) ?? '{}');
      statistics = isObject(parsed) ? parsed : {};
    } catch {
      statistics = {};
    }
  }
  for (const key of Object.keys(statistics)) {
    if (key.toLowerCase() === 'comments') {
      delete statistics[key];
    }
  }
  return (
    dotnetJson(statistics) +
    '\n\n' +
    'Attached: the client also shows these statistics (and the voted comments, if any). You do not see ' +
    'the comments, so do not describe their content; answer from the statistics, briefly.'
  );
};
