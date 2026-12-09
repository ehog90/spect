import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { readOnly } from '../../../common/utils/mcp-schema';
import { resolveTimeRange } from '../../../common/utils/time-range';
import * as schemas from '../dto/thread.schemas';
import { parseVoteFilter } from '../utils/vote-reducers';
import { VoteRepositoryService } from '../services/vote-repository.service';

const MAX_COMMENT_LIMIT = 200;

const validate = (
  userId: string,
  vote: string,
  lastHours: number | null,
  from: string | null,
  to: string | null,
) => {
  const id = userId?.trim() ?? '';
  if (id.length === 0) {
    throw new ArgumentError(
      'userId is required: use the Disqus user ID (search_users finds it from a name).',
    );
  }
  const upvotes = parseVoteFilter(vote);
  if (upvotes === undefined) {
    throw new ArgumentError('vote must be all, up or down.');
  }
  return { id, upvotes, ...resolveTimeRange(lastHours, from, to) };
};

@Injectable()
export class VoteTools {
  constructor(private readonly voteRepository: VoteRepositoryService) {}

  @Tool({
    name: 'get_user_votes',
    title: "Get a user's votes",
    description:
      'What a user upvoted and/or downvoted (Hungarian: ápvót = upvote, dánvót = downvote): the votes the user cast on comments posted in a time window (at most 31 days), ' +
      'with statistics (totals, the authors, forums and threads voted on most, a timeline) and the voted comments, newest first, as IDs only. ' +
      'The window is applied to the post time of the comments, because votes carry no time of their own. ' +
      'Use either lastHours (for example 5, or 120 for 5 days) or from/to, not both. Defaults to the last 24 hours. ' +
      'By default (process false) nothing is loaded: the client loads and shows the votes from these parameters, and you do not see them.',
    inputSchema: schemas.getUserVotesInput,
    outputSchema: schemas.getUserVotesOutput,
    annotations: readOnly("Get a user's votes"),
  })
  async getUserVotes({
    userId,
    vote,
    lastHours,
    from,
    to,
    limit,
  }: z.infer<typeof schemas.getUserVotesInput>) {
    const window = validate(userId, vote, lastHours, from, to);
    // The SPECT chat does not call this without process: it hands the parameters to its client, which loads the
    // same result from GET /api/votes/user-votes.
    return this.voteRepository.getUserVotesCast(
      window.id,
      window.from,
      window.to,
      window.upvotes,
      Math.min(Math.max(limit, 0), MAX_COMMENT_LIMIT),
    );
  }

  @Tool({
    name: 'get_user_votes_received',
    title: 'Get the votes a user received',
    description:
      "How many upvotes and/or downvotes a user got, and from whom (Hungarian: ápvót = upvote, dánvót = downvote): the votes the user's own comments posted in a time window (at most 31 days) received, " +
      'with statistics (totals, the voters who voted on the user most, the forums and threads with the most votes, a timeline) and the voted comments, newest first, as IDs with their vote counts. ' +
      "The window is applied to the post time of the user's comments, because votes carry no time of their own. " +
      'Use either lastHours (for example 5, or 120 for 5 days) or from/to, not both. Defaults to the last 24 hours. ' +
      'By default (process false) nothing is loaded: the client loads and shows the votes from these parameters, and you do not see them.',
    inputSchema: schemas.getUserVotesReceivedInput,
    outputSchema: schemas.getUserVotesReceivedOutput,
    annotations: readOnly('Get the votes a user received'),
  })
  async getUserVotesReceived({
    userId,
    vote,
    lastHours,
    from,
    to,
    limit,
  }: z.infer<typeof schemas.getUserVotesReceivedInput>) {
    const window = validate(userId, vote, lastHours, from, to);
    // Without process the SPECT chat hands the parameters to its client (GET /api/votes/user-votes-received).
    return this.voteRepository.getUserVotesReceived(
      window.id,
      window.from,
      window.to,
      window.upvotes,
      Math.min(Math.max(limit, 0), MAX_COMMENT_LIMIT),
    );
  }

  @Tool({
    name: 'get_user_vote_balance',
    title: "Get a user's given and received votes",
    description:
      "A user's vote balance in a time window (at most 31 days): the upvotes and/or downvotes the user gave and the ones the user's comments received, side by side " +
      '(Hungarian: ápvót = upvote, dánvót = downvote), with the users the most votes were exchanged with (given to them and received from them) and a timeline of both directions. No comment list. ' +
      'The window is applied to the post time of the comments voted on, because votes carry no time of their own. ' +
      'Use either lastHours (for example 5, or 120 for 5 days) or from/to, not both. Defaults to the last 24 hours. ' +
      'By default (process false) nothing is loaded: the client loads and shows the balance from these parameters, and you do not see it.',
    inputSchema: schemas.getUserVoteBalanceInput,
    outputSchema: schemas.getUserVoteBalanceOutput,
    annotations: readOnly("Get a user's given and received votes"),
  })
  async getUserVoteBalance({
    userId,
    vote,
    lastHours,
    from,
    to,
  }: z.infer<typeof schemas.getUserVoteBalanceInput>) {
    const window = validate(userId, vote, lastHours, from, to);
    // Without process the SPECT chat hands the parameters to its client (GET /api/votes/user-vote-balance).
    return this.voteRepository.getUserVoteBalance(
      window.id,
      window.from,
      window.to,
      window.upvotes,
    );
  }
}
