import { Comment, Thread } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter } from 'mongoose';

import { ChronologyCursor } from '../../../common/utils/chronology-cursor';
import { ChronologyRow } from '../dto/thread.dto';
import { CommentRecord, ThreadRecord } from '../types/records';

/** The lists and searches never need the per-bucket stats or the search keys. */
const THREAD_LIST_PROJECTION = { st: 0, sk: 0 };

/** Threads (`threads`) and the comments of a thread (`comments-all`), the queries of SpectBackend.Core's MongoDao. */
@Injectable()
export class ThreadRepositoryService {
  constructor(
    @InjectModel(Thread.name) private readonly threads: Model<Thread>,
    @InjectModel(Comment.name) private readonly comments: Model<Comment>,
  ) {}

  /** The full thread document (with its stats). */
  getThread(threadId: string): Promise<ThreadRecord | null> {
    return this.threads.findOne({ tId: threadId }).lean<ThreadRecord>().exec();
  }

  /**
   * Title or slug matching the text as a case-insensitive regular expression. The trigram prefilter of the .NET
   * server was only used after a search key backfill in the API process, never in the MCP server.
   */
  private searchFilter(search: string): QueryFilter<Thread> {
    return {
      $or: [
        { cT: { $regex: search, $options: 'i' } },
        { s: { $regex: search, $options: 'i' } },
      ],
    };
  }

  private list(
    filter: QueryFilter<Thread>,
    sort: Record<string, 1 | -1>,
    limit: number,
  ): Promise<ThreadRecord[]> {
    return this.threads
      .find(filter, THREAD_LIST_PROJECTION)
      .sort(sort)
      .limit(limit)
      .lean<ThreadRecord[]>()
      .exec();
  }

  searchThreads(search: string, limit: number): Promise<ThreadRecord[]> {
    return this.list(this.searchFilter(search), { t: -1 }, limit);
  }

  /** Threads created in the last `windowMs`, most comments first. */
  getLastThreads(windowMs: number, limit: number): Promise<ThreadRecord[]> {
    return this.list(
      { t: { $gte: new Date(Date.now() - windowMs) } },
      { cc: -1 },
      limit,
    );
  }

  /** Threads created in the last `windowMs` matching the text, newest first. */
  getLastThreadsFiltered(
    windowMs: number,
    search: string,
    limit: number,
  ): Promise<ThreadRecord[]> {
    return this.list(
      {
        $and: [
          { t: { $gte: new Date(Date.now() - windowMs) } },
          this.searchFilter(search),
        ],
      },
      { t: -1 },
      limit,
    );
  }

  /** Threads created since local midnight (DateTime.Today), most comments first. */
  getThreadsToday(limit: number): Promise<ThreadRecord[]> {
    return this.list({ t: { $gte: today() } }, { cc: -1 }, limit);
  }

  /** Threads created since local midnight matching the text, newest first. */
  getThreadsTodayFiltered(
    search: string,
    limit: number,
  ): Promise<ThreadRecord[]> {
    return this.list(
      { $and: [{ t: { $gte: today() } }, this.searchFilter(search)] },
      { t: -1 },
      limit,
    );
  }

  /** The newest threads of a forum by creation time, optionally created before a time. */
  getLastThreadsOfForum(
    forumId: string,
    limit: number,
    before: Date | null,
  ): Promise<ThreadRecord[]> {
    const filter: QueryFilter<Thread> = { f: forumId };
    if (before) {
      filter.t = { $lt: before };
    }
    return this.list(filter, { t: -1 }, limit);
  }

  /** Every comment of a thread posted from `from` on, in natural order. */
  getCommentsForThread(
    threadId: string,
    from: Date | null | undefined,
  ): Promise<CommentRecord[]> {
    return this.comments
      .find({
        'comment.time': { $gte: from ?? new Date(-62135596800000) },
        'thread.threadId': threadId,
      })
      .lean<CommentRecord[]>()
      .exec();
  }

  /**
   * A page of a thread's top-level comments (newest first, after the cursor), each with every reply below it.
   */
  async getChronologyRoots(
    threadId: string,
    from: Date | null | undefined,
    after: ChronologyCursor | null,
    limit: number,
  ): Promise<ChronologyRow[]> {
    const filter: QueryFilter<Comment> = {
      $and: [
        { 'thread.threadId': threadId },
        { 'comment.time': { $gte: from ?? new Date(-62135596800000) } },
        { p: { $in: [null, ''] } },
        ...(after
          ? [
              {
                $or: [
                  { 'comment.time': { $lt: after.time } },
                  {
                    'comment.time': after.time,
                    'comment.disqusId': { $lt: after.disqusId },
                  },
                ],
              },
            ]
          : []),
      ],
    };
    const roots = await this.comments
      .find(filter)
      .sort({ 'comment.time': -1, 'comment.disqusId': -1 })
      .limit(limit)
      .lean<CommentRecord[]>()
      .exec();
    if (roots.length === 0) {
      return [];
    }
    const rows = await this.comments
      .aggregate<ChronologyRow>([
        {
          $match: {
            'thread.threadId': threadId,
            'comment.disqusId': {
              $in: roots.map((root) => root.comment?.disqusId),
            },
          },
        },
        {
          $graphLookup: {
            from: this.comments.collection.collectionName,
            startWith: '$comment.disqusId',
            connectFromField: 'comment.disqusId',
            connectToField: 'p',
            as: 'replies',
            restrictSearchWithMatch: { 'thread.threadId': threadId },
          },
        },
      ])
      .exec();
    const byId = new Map<string, ChronologyRow>();
    for (const row of rows) {
      const id = row.comment?.disqusId ?? '';
      if (!byId.has(id)) {
        byId.set(id, row);
      }
    }
    return roots
      .filter((root) => byId.has(root.comment?.disqusId ?? ''))
      .map((root) => byId.get(root.comment?.disqusId ?? '')!);
  }

  /** Comment counts per author of a thread's comments posted from `from` on. */
  async getParticipatedUsers(
    threadId: string,
    from: Date | null | undefined,
  ): Promise<Map<string, number>> {
    const groups = await this.comments
      .aggregate<{ _id: string | null; count: number }>([
        {
          $match: {
            'thread.threadId': threadId,
            'comment.time': { $gte: from ?? new Date(-62135596800000) },
          },
        },
        { $group: { _id: '$comment.author.userId', count: { $sum: 1 } } },
      ])
      .exec();
    return new Map(
      groups
        .filter((group) => group._id != null)
        .map((group) => [group._id as string, group.count]),
    );
  }

  /** A forum's comments posted from `from` on, newest first; `limit` 0 reads them all. */
  getForumCommentsSince(
    forumId: string,
    from: Date,
    limit: number,
  ): Promise<CommentRecord[]> {
    return this.comments
      .find({ forum: forumId, 'comment.time': { $gte: from } })
      .sort({ 'comment.time': -1, 'comment.disqusId': -1 })
      .limit(limit)
      .hint({ 'comment.time': -1 })
      .lean<CommentRecord[]>()
      .exec();
  }

  /** The newest comments of a thread, replies included. */
  getLastThreadComments(
    threadId: string,
    limit: number,
  ): Promise<CommentRecord[]> {
    return this.comments
      .find({ 'thread.threadId': threadId })
      .sort({ 'comment.time': -1, 'comment.disqusId': -1 })
      .limit(limit)
      .lean<CommentRecord[]>()
      .exec();
  }
}

/** Local midnight of today, as DateTime.Today (the container's time zone is Europe/Budapest). */
const today = (): Date => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};
