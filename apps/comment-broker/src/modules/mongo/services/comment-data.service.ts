import { Comment, CommentDocument } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

@Injectable()
export class CommentDataService {
  constructor(
    @InjectModel(Comment.name)
    private readonly commentsModel: Model<CommentDocument>,
  ) {}

  public getLatestComments(startsFrom: Date) {
    return this.commentsModel.aggregate([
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
    return (await this.commentsModel
      .findOne({
        'comment.disqusId': commentId,
      })
      .select({ disqusId: 1 })) as Partial<CommentDocument>;
  }

  public async getExistingCommentsFromThese(
    commentIds: string[],
  ): Promise<CommentDocument[]> {
    return await this.commentsModel
      .find({
        'comment.disqusId': { $in: commentIds },
      })
      .lean();
  }
}
