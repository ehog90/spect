import { Robot, RobotDocument } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

export interface RobotInput {
  apiKey: string | null;
  at: string | null;
  notes: string | null;
  secret: string | null;
}

@Injectable()
export class RobotDaoService {
  constructor(
    @InjectModel(Robot.name) private robotModel: Model<RobotDocument>,
  ) {}

  public findAll(): Promise<Robot[]> {
    return this.robotModel.find({}).lean<Robot[]>();
  }

  // Bypasses Mongoose validation on purpose: omitted credentials are stored as null.
  public async add(robot: RobotInput): Promise<void> {
    await this.robotModel.collection.insertOne({ ...robot });
  }

  public async removeByApiKey(apiKey: string | null): Promise<void> {
    await this.robotModel.deleteOne({ apiKey });
  }
}
