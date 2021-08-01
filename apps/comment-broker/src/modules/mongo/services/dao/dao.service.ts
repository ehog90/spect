import { Injectable } from '@nestjs/common';
import { Model, QueryCursor } from 'mongoose';
import {
  WatchedForum,
  WatchedForumDocument,
} from '../../schema/watched-forum.schema';
import { InjectModel } from '@nestjs/mongoose';
import { Comment, CommentDocument } from '../../schema/comment.schema';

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

  public getLatestComments(
    startsFrom: Date,
  ): QueryCursor<Partial<CommentDocument>> {
    return this.commentsTtlModel
      .find({
        'comment.time': { $gt: startsFrom },
      })
      .select({ 'comment.disqusId': 1 })
      .lean()
      .cursor() as QueryCursor<Partial<CommentDocument>>;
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
