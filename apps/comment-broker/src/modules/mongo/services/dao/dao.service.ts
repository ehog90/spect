import {
  Comment,
  CommentDocument,
  Thread,
  ThreadDocument,
  ThreadStat,
  WatchedForum,
  WatchedForumDocument,
} from '@ehog90/spect-entities/mongo';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

@Injectable()
export class DaoService {
  constructor(
    @InjectModel(WatchedForum.name)
    private readonly watchedForumModel: Model<WatchedForumDocument>,
    @InjectModel(Comment.name)
    private readonly commentsTtlModel: Model<CommentDocument>,
    @InjectModel(Thread.name)
    private readonly threadModel: Model<ThreadDocument>,
  ) {}

  // Per-thread activity buckets (`st`), keyed by thread ID. Threads without stats are omitted.
  public async getThreadStats(
    threadIds: string[],
  ): Promise<Map<string, Record<string, ThreadStat>>> {
    const result = new Map<string, Record<string, ThreadStat>>();
    if (threadIds.length === 0) return result;
    const threads = await this.threadModel
      .find({ tId: { $in: threadIds } })
      .select({ tId: 1, st: 1 })
      .lean();
    for (const thread of threads) {
      if (thread.st) result.set(thread.tId, thread.st);
    }
    return result;
  }

  public async getAllWatchedForums(): Promise<WatchedForum[]> {
    return await this.watchedForumModel.find().lean();
  }

  public async getActiveWatchedForums(): Promise<WatchedForum[]> {
    return await this.watchedForumModel.find({ deactivated: false }).lean();
  }

  public getLatestComments(startsFrom: Date) {
    return this.commentsTtlModel.aggregate([
      {
        $match: {
          'comment.time': { $gt: startsFrom },
        },
      },
      {
        $project: { 'comment.disqusId': 1 },
      },
    ]);
  }

  public async getSavedComment(commentId): Promise<Partial<CommentDocument>> {
    return (await this.commentsTtlModel
      .findOne({
        'comment.disqusId': commentId,
      })
      .select({ disqusId: 1 })) as Partial<CommentDocument>;
  }

  public async getExistingCommentsFromThese(
    commentIds: string[],
  ): Promise<CommentDocument[]> {
    return await this.commentsTtlModel
      .find({
        'comment.disqusId': { $in: commentIds },
      })
      .lean();
  }
}
