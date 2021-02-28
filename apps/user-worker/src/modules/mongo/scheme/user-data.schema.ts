import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema()
export class UserNames {
  @Prop()
  dn: string;

  @Prop()
  un: string;
}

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

@Schema({ collection: 'users' })
export class UserData {
  @Prop()
  userId: string;

  @Prop()
  kw: string[];

  @Prop()
  about: string | null;

  @Prop()
  cn: string | null;

  @Prop()
  li: number | null;

  @Prop()
  lastSeen: Date;

  @Prop()
  joinDate: Date;

  @Prop()
  status: string;

  @Prop({ type: UserNames })
  names: UserNames;

  @Prop({ type: Benchmark })
  bm: Benchmark;
}

export const UserDataSchema = SchemaFactory.createForClass(UserData);
export type UserDataDocument = UserData & Document;
