import type { ChronologyCursor, CommentTextQuery } from '@ehog90/spect-common';
import {
  Comment,
  type CommentGeoEntity,
  Regoring,
} from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { QueryFilter, Model, QueryOptions } from 'mongoose';

import { commentTextFilter } from '../utils/comment-text-filter';

/** Matches the per-user compound index `{ comment.author.userId: 1, comment.time: -1, comment.disqusId: -1 }`. */
const USER_TIME_DISQUS_INDEX_HINT = {
  'comment.author.userId': 1,
  'comment.time': -1,
  'comment.disqusId': -1,
};
const TIME_INDEX_HINT = { 'comment.time': -1 };
const NEWEST_FIRST = { 'comment.time': -1, 'comment.disqusId': -1 } as const;

/** Upper bound on reply depth when walking a comment tree up or down; guards against cycles. */
export const MAX_COMMENT_DEPTH = 100;

export type CommentSearch = {
  userIds: string[];
  forumIds: string[];
  textQuery: CommentTextQuery | null;
  limit: number;
  before?: ChronologyCursor | null;
};

/** Comments (`comments-all`) and regorings (`regorings`): the queries of the comment tools. */
@Injectable()
export class CommentRepositoryService {
  constructor(
    @InjectModel(Comment.name) private readonly comments: Model<Comment>,
    @InjectModel(Regoring.name) private readonly regorings: Model<Regoring>,
  ) {}

  /** The comments of the last 10 minutes, newest first. */
  getRecentComments(): Promise<Comment[]> {
    return this.comments
      .find({ 'comment.time': { $gt: new Date(Date.now() - 10 * 60_000) } })
      .sort({ 'comment.time': -1 })
      .lean<Comment[]>()
      .exec();
  }

  getComment(commentId: string): Promise<Comment | null> {
    return this.comments
      .findOne({ 'comment.disqusId': commentId })
      .lean<Comment>()
      .exec();
  }

  /** True when the comment is saved but was not analysed by the geolocation step of spect-ai-pipeline yet. */
  async isWithoutGeo(commentId: string): Promise<boolean> {
    const found = await this.comments
      .exists({ 'comment.disqusId': commentId, geo: { $exists: false } })
      .exec();
    return found !== null;
  }

  /** Stores the places of a comment on the comment, and on its copy when it is a regoring. */
  async setCommentGeo(commentId: string, geo: CommentGeoEntity): Promise<void> {
    const filter = { 'comment.disqusId': commentId };
    const update = { $set: { geo } };
    // The regoring first: the geolocation step takes a comment with `geo` as done, so a failure in between is retried.
    await this.regorings.updateOne(filter, update).exec();
    await this.comments.updateOne(filter, update).exec();
  }

  /** A user's comments posted in [from, to), newest first; a limit of 0 reads them all. */
  getUserCommentsInRange(
    userId: string,
    from: Date,
    to: Date,
    limit: number,
  ): Promise<Comment[]> {
    return this.comments
      .find(userRange(userId, from, to))
      .sort({ 'comment.time': -1 })
      .hint(USER_TIME_DISQUS_INDEX_HINT)
      .limit(limit)
      .lean<Comment[]>()
      .exec();
  }

  countUserCommentsInRange(
    userId: string,
    from: Date,
    to: Date,
  ): Promise<number> {
    return this.comments
      .countDocuments(userRange(userId, from, to))
      .hint(USER_TIME_DISQUS_INDEX_HINT)
      .exec();
  }

  /** The texts of a user's comments posted in [from, to), in no particular order. */
  async *getUserCommentMessagesInRange(
    userId: string,
    from: Date,
    to: Date,
  ): AsyncGenerator<string | null> {
    const cursor = this.comments
      .find(userRange(userId, from, to), { 'comment.message.raw': 1 })
      .hint(USER_TIME_DISQUS_INDEX_HINT)
      .allowDiskUse(true)
      .batchSize(1000)
      .lean<Comment>()
      .cursor();
    for await (const comment of cursor) {
      yield (comment as Comment).comment?.message?.raw ?? null;
    }
  }

  /** The times and texts of a user's comments posted in [from, to), in no particular order. */
  async *getUserCommentTimesAndMessagesInRange(
    userId: string,
    from: Date,
    to: Date,
  ): AsyncGenerator<{ time: Date; raw: string | null }> {
    const cursor = this.comments
      .find(userRange(userId, from, to), {
        'comment.time': 1,
        'comment.message.raw': 1,
      })
      .hint(USER_TIME_DISQUS_INDEX_HINT)
      .allowDiskUse(true)
      .batchSize(2000)
      .lean<Comment>()
      .cursor();
    for await (const comment of cursor) {
      const body = (comment as Comment).comment;
      yield { time: body?.time, raw: body?.message?.raw ?? null };
    }
  }

  /** Comments of the thread replying to any of the parents (natural order, at most `limit`). */
  getRepliesToComments(
    threadId: string,
    parentCommentIds: string[],
    limit: number,
  ): Promise<Comment[]> {
    return this.comments
      .find({ 'thread.threadId': threadId, p: { $in: parentCommentIds } })
      .limit(limit)
      .lean<Comment[]>()
      .exec();
  }

  /** Comments of the thread posted in [from, to], oldest first. */
  getThreadCommentsInRange(
    threadId: string,
    from: Date,
    to: Date,
    limit: number,
  ): Promise<Comment[]> {
    return this.comments
      .find({
        'thread.threadId': threadId,
        'comment.time': { $gte: from, $lte: to },
      })
      .sort({ 'comment.time': 1, 'comment.disqusId': 1 })
      .limit(limit)
      .lean<Comment[]>()
      .exec();
  }

  /** The ancestors of a comment, from the top-level root down to its direct parent. Null when it does not exist. */
  async getCommentParents(commentId: string): Promise<Comment[] | null> {
    const comment = await this.getComment(commentId);
    if (!comment) {
      return null;
    }
    const parents: Comment[] = [];
    const visited = new Set([commentId]);
    let parentId = comment.p;
    while (
      parentId &&
      parents.length < MAX_COMMENT_DEPTH &&
      !visited.has(parentId)
    ) {
      visited.add(parentId);
      const parent = await this.getComment(parentId);
      if (!parent) {
        break;
      }
      parents.push(parent);
      parentId = parent.p;
    }
    return parents.reverse();
  }

  /** Every reply below a comment at any depth, oldest first, at most `limit`. Null when it does not exist. */
  async getCommentReplies(
    commentId: string,
    limit: number,
  ): Promise<Comment[] | null> {
    const comment = await this.getComment(commentId);
    if (!comment) {
      return null;
    }
    const replies: Comment[] = [];
    const threadId = comment.thread?.threadId;
    if (!threadId) {
      return replies;
    }
    const visited = new Set([commentId]);
    let frontier = [commentId];
    for (
      let depth = 0;
      depth < MAX_COMMENT_DEPTH &&
      frontier.length > 0 &&
      replies.length < limit;
      depth++
    ) {
      const found = await this.getRepliesToComments(
        threadId,
        frontier,
        limit - replies.length,
      );
      frontier = [];
      for (const reply of found) {
        const replyId = reply.comment.disqusId;
        if (!visited.has(replyId)) {
          visited.add(replyId);
          replies.push(reply);
          frontier.push(replyId);
        }
      }
    }
    return replies.sort(
      (a, b) =>
        new Date(a.comment.time).getTime() - new Date(b.comment.time).getTime(),
    );
  }

  /** Comments of the same thread posted within ±window of a comment, oldest first. Null when it does not exist. */
  async getCommentThreadContext(
    commentId: string,
    windowMs: number,
    limit: number,
  ): Promise<Comment[] | null> {
    const comment = await this.getComment(commentId);
    if (!comment) {
      return null;
    }
    const threadId = comment.thread?.threadId;
    if (!threadId) {
      return [];
    }
    const time = new Date(comment.comment.time).getTime();
    return this.getThreadCommentsInRange(
      threadId,
      new Date(time - windowMs),
      new Date(time + windowMs),
      limit,
    );
  }

  /** The newest regorings posted in the last `periodMs`; a limit of 0 reads them all. */
  getLatestRegorings(
    periodMs: number,
    forumId: string | null,
    limit: number,
    offset: number,
  ): Promise<Comment[]> {
    const filter: QueryFilter<Comment> = {
      'comment.time': { $gt: new Date(Date.now() - periodMs) },
    };
    if (forumId !== null) {
      filter.forum = forumId;
    }
    const query = this.regorings.find(filter).sort({ 'comment.time': -1 });
    if (limit !== 0) {
      query.limit(limit);
    }
    if (offset !== 0) {
      query.skip(offset);
    }
    return query.lean<Comment[]>().exec();
  }

  /** A user's regorings, newest first, at most `limit`. */
  getRegoringsByUser(userId: string, limit: number): Promise<Comment[]> {
    return this.regorings
      .find({ 'comment.author.userId': userId })
      .sort({ 'comment.time': -1 })
      .limit(limit)
      .lean<Comment[]>()
      .exec();
  }

  /** Comments by text, author and forum, newest first. */
  searchComments(search: CommentSearch): Promise<Comment[]> {
    return this.search(this.comments, true, search);
  }

  // Regorings are comments in their own collection, so the search is the same; only the index hints differ.
  searchRegorings(search: CommentSearch): Promise<Comment[]> {
    return this.search(this.regorings, false, search);
  }

  private search(
    model: Model<Comment>,
    useCommentIndexes: boolean,
    search: CommentSearch,
  ): Promise<Comment[]> {
    const { userIds, forumIds, textQuery, limit, before } = search;
    const userFilter = { 'comment.author.userId': { $in: userIds } };
    // The query is validated and normalised by CommentTextQuery.tryCreate before it gets here.
    const textFilter = textQuery ? commentTextFilter(textQuery) : null;
    let filter: QueryFilter<Comment>;
    if (textFilter === null && userIds.length > 0) {
      filter = userFilter;
    } else if (textFilter !== null && userIds.length === 0) {
      filter = textFilter;
    } else if (textFilter !== null) {
      filter = { $and: [userFilter, textFilter] };
    } else {
      // No text and no author: the newest comments, of the given forums (filter added below) or of all forums.
      filter = {};
    }
    if (forumIds.length > 0) {
      filter = { $and: [{ forum: { $in: forumIds } }, filter] };
    }
    if (before) {
      filter = {
        $and: [
          filter,
          {
            $or: [
              { 'comment.time': { $lt: before.time } },
              {
                'comment.time': before.time,
                'comment.disqusId': { $lt: before.disqusId },
              },
            ],
          },
        ],
      };
    }

    const options: QueryOptions = {
      allowDiskUse: true,
      batchSize: limit === 0 ? undefined : limit,
    };
    const query = model.find(filter, null, options).sort(NEWEST_FIRST);
    if (limit !== 0) {
      query.limit(limit);
    }
    // The unanchored case-insensitive regex can't use an index, so the hint pins the index that bounds the scan: with
    // users, the per-user index reads only their comments already in (time, disqusId) order; without users,
    // { comment.time: -1 } reads the time range. The regorings collection is small and has no such indexes.
    if (useCommentIndexes) {
      query.hint(
        userIds.length > 0 ? USER_TIME_DISQUS_INDEX_HINT : TIME_INDEX_HINT,
      );
    }
    return query.lean<Comment[]>().exec();
  }
}

const userRange = (
  userId: string,
  from: Date,
  to: Date,
): QueryFilter<Comment> => ({
  'comment.author.userId': userId,
  'comment.time': { $gte: from, $lt: to },
});
