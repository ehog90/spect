import { WatchedForum, WatchedForumDocument } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

@Injectable()
export class WatchedForumDataService {
  constructor(
    @InjectModel(WatchedForum.name)
    private readonly watchedForumModel: Model<WatchedForumDocument>,
  ) {}

  public async getAllWatchedForums(): Promise<WatchedForum[]> {
    return await this.watchedForumModel.find().lean();
  }

  public async getActiveWatchedForums(): Promise<WatchedForum[]> {
    return await this.watchedForumModel.find({ deactivated: false }).lean();
  }
}
