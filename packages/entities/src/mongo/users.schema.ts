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

  @Prop({ type: [String] })
  otherNames?: string[];

  @Prop({ type: 'object' })
  abf: unknown;

  @Prop({ type: 'object' })
  hs: unknown;
}

export const UserSchema = SchemaFactory.createForClass(User);

// Synced from the live disqus-finder-dotnet `users` collection.
// NOTE: `watched` and `deleted` are indexed on the live collection but are not
// declared fields on this schema.
UserSchema.index({ userId: 1 }, { unique: true });
UserSchema.index({ watched: 1 });
UserSchema.index({ deleted: 1 });
UserSchema.index({ updated: 1 });
UserSchema.index({ 'names.d': 1 });
UserSchema.index({ 'names.u': 1 });
UserSchema.index({ label: 1 });
UserSchema.index({ otherNames: 1 });
UserSchema.index({ watched: 1, status: 1 });
UserSchema.index({ label: 1, status: 1 });
UserSchema.index({ flagbot: 1 });
UserSchema.index({ lastSeen: -1 });
UserSchema.index({ lastSeen: 1, updated: 1, status: 1 });
UserSchema.index({ updated: 1, lastSeen: 1, status: 1, userId: 1 });
