import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryCursor } from 'mongoose';
import { UserData, UserDataDocument } from '../../scheme/user-data.schema';

@Injectable()
export class DaoService {
  constructor(
    @InjectModel(UserData.name) private userDataModel: Model<UserDataDocument>,
  ) {}

  public getAllUsersCursored(): QueryCursor<UserDataDocument> {
    return this.userDataModel.find().cursor();
  }

  public getLastUpdatedUsersCursored(hours = 1): QueryCursor<UserDataDocument> {
    return this.userDataModel
      .find({
        lastSeen: { $gte: new Date(Date.now() - 1000 * 60 * 60 * hours) },
      })
      .cursor();
  }

  public async getUser(userId: string): Promise<UserDataDocument> {
    return await this.userDataModel.findOne({ userId }).exec();
  }
}
