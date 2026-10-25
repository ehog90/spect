import {
  Comment,
  CommentDocument,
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
  ) {}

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
