import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { UserStatus } from '../user/index.js';

export type UserDocument = User & Document;

export class Benchmark {
  @Prop()
  d: Date;

  @Prop()
  r: number;

  @Prop()
  l: string;

  @Prop()
  lc: number;

  @Prop()
  pc: number;
}

export class UserNames {
  @Prop()
  d: string;

  @Prop()
  u: string;
}

@Schema({ collection: 'users' })
export class User {
  @Prop()
  userId: string;

  @Prop()
  about: string;

  @Prop()
  kw: string[];

  @Prop()
  cn?: string;

  @Prop()
  li?: number;

  @Prop()
  label?: string;

  @Prop()
  blocked?: boolean;

  @Prop()
  lastSeen: Date;

  @Prop()
  joinDate: Date;

  @Prop({ required: true })
  updated: Date;

  @Prop()
  flagbot?: boolean;

  @Prop()
  status: UserStatus;

  @Prop()
  bm: Benchmark;

  @Prop({ type: [Benchmark] })
  bh?: Benchmark[];

  @Prop()
  names: UserNames;

  @Prop({ type: 'object' })
  abf: unknown;

  @Prop({ type: 'object' })
  hs: unknown;
}

export const UserSchema = SchemaFactory.createForClass(User);
