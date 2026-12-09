/* eslint-disable @typescript-eslint/indent -- conflicts with prettier on decorated class properties */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type RobotDocument = Robot & Document;

@Schema({ collection: 'robots' })
export class Robot {
  @Prop({ required: true, unique: true, index: true })
  apiKey: string;

  @Prop()
  at?: string;

  @Prop()
  notes?: string;

  @Prop()
  secret?: string;
}

export const RobotSchema = SchemaFactory.createForClass(Robot);
