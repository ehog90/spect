import { UserData, UserDataDocument } from './../schemas/user-data.schema';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryCursor } from 'mongoose';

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
}
