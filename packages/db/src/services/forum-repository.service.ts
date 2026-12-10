import { WatchedForum } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

/** Watched forums (`watched-forums`). */
@Injectable()
export class ForumRepositoryService {
  constructor(
    @InjectModel(WatchedForum.name)
    private readonly forums: Model<WatchedForum>,
  ) {}

  getAllWatchedForums(): Promise<WatchedForum[]> {
    return this.forums.find({}).lean<WatchedForum[]>().exec();
  }

  getActiveWatchedForums(): Promise<WatchedForum[]> {
    return this.forums
      .find({ deactivated: { $ne: true } })
      .lean<WatchedForum[]>()
      .exec();
  }

  async getWatchedForum(disqusId: string): Promise<WatchedForum | null> {
    return this.forums.findOne({ disqusId }).lean<WatchedForum>().exec();
  }
}
