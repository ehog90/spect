import { Comment } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  CastVote,
  CastVoteReducer,
  ReceivedVoteComment,
  ReceivedVoteReducer,
  VoteBalanceReducer,
  voteFilterName,
} from '../utils/vote-reducers';

/** Matches the per-user compound index { comment.author.userId: 1, comment.time: -1, comment.disqusId: -1 }. */
const USER_TIME_DISQUS_INDEX = {
  'comment.author.userId': 1,
  'comment.time': -1,
  'comment.disqusId': -1,
};

const THREAD_FIELDS = {
  f: '$forum',
  th: '$thread.threadId',
  tn: '$thread.name',
  tl: '$thread.link',
};

/** The votes of `comments-all` (the embedded `votes.up` / `votes.down`), reduced into statistics. */
@Injectable()
export class VoteRepositoryService {
  constructor(
    @InjectModel(Comment.name) private readonly comments: Model<Comment>,
  ) {}

  /**
   * The votes a user cast on the comments posted in [from, to), newest comment first. The comment.time index bounds
   * the scan; the voter is checked on each comment of the window.
   */
  private castVotes(
    userId: string,
    from: Date,
    to: Date,
    upvotes: boolean | null,
  ): AsyncIterable<CastVote> {
    const voter: object[] = [];
    if (upvotes !== false) voter.push({ 'votes.up': userId });
    if (upvotes !== true) voter.push({ 'votes.down': userId });
    return this.comments
      .aggregate<CastVote>([
        { $match: { 'comment.time': { $gte: from, $lt: to }, $or: voter } },
        { $sort: { 'comment.time': -1 } },
        {
          $project: {
            _id: 0,
            id: '$comment.disqusId',
            t: '$comment.time',
            ...THREAD_FIELDS,
            a: '$comment.author.userId',
            an: '$comment.author.displayName',
            up: { $in: [userId, { $ifNull: ['$votes.up', []] }] },
          },
        },
      ])
      .option({ allowDiskUse: true, hint: { 'comment.time': -1 } })
      .cursor({ batchSize: 1000 });
  }

  /**
   * A user's comments posted in [from, to) with at least one vote of the counted direction, newest first, with the
   * voter IDs (empty for a direction the filter excludes).
   */
  private receivedVotes(
    userId: string,
    from: Date,
    to: Date,
    upvotes: boolean | null,
  ): AsyncIterable<ReceivedVoteComment> {
    const voted: object[] = [];
    if (upvotes !== false) voted.push({ 'votes.up.0': { $exists: true } });
    if (upvotes !== true) voted.push({ 'votes.down.0': { $exists: true } });
    const voters = (field: string, included: boolean) =>
      included ? { $ifNull: [`$votes.${field}`, []] } : { $literal: [] };
    return this.comments
      .aggregate<ReceivedVoteComment>([
        {
          $match: {
            'comment.author.userId': userId,
            'comment.time': { $gte: from, $lt: to },
            $or: voted,
          },
        },
        { $sort: { 'comment.time': -1 } },
        {
          $project: {
            _id: 0,
            id: '$comment.disqusId',
            t: '$comment.time',
            ...THREAD_FIELDS,
            up: voters('up', upvotes !== false),
            down: voters('down', upvotes !== true),
          },
        },
      ])
      .option({ allowDiskUse: true, hint: USER_TIME_DISQUS_INDEX })
      .cursor({ batchSize: 1000 });
  }

  async getUserVotesCast(
    userId: string,
    from: Date,
    to: Date,
    upvotes: boolean | null,
    commentLimit: number,
  ) {
    const reducer = new CastVoteReducer(from, to, commentLimit);
    for await (const vote of this.castVotes(userId, from, to, upvotes)) {
      reducer.add(vote);
    }
    return reducer.build(userId, voteFilterName(upvotes));
  }

  async getUserVotesReceived(
    userId: string,
    from: Date,
    to: Date,
    upvotes: boolean | null,
    commentLimit: number,
  ) {
    const reducer = new ReceivedVoteReducer(from, to, commentLimit);
    for await (const comment of this.receivedVotes(userId, from, to, upvotes)) {
      reducer.add(comment);
    }
    return reducer.build(userId, voteFilterName(upvotes));
  }

  /** The given and the received scans run at the same time, each into its own half of the reducer. */
  async getUserVoteBalance(
    userId: string,
    from: Date,
    to: Date,
    upvotes: boolean | null,
  ) {
    const reducer = new VoteBalanceReducer(from, to);
    await Promise.all([
      (async () => {
        for await (const vote of this.castVotes(userId, from, to, upvotes)) {
          reducer.given.addCast(vote);
        }
      })(),
      (async () => {
        for await (const comment of this.receivedVotes(
          userId,
          from,
          to,
          upvotes,
        )) {
          reducer.received.addReceived(comment);
        }
      })(),
    ]);
    return reducer.build(userId, voteFilterName(upvotes));
  }
}
