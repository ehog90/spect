import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { USER_BLOCK_TYPES, UserBlockType, UserStatus } from '../user/index.js';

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

export class UserBlock {
  @Prop({ type: String, required: true, enum: USER_BLOCK_TYPES })
  type: UserBlockType;

  @Prop({ type: Date, required: true })
  since: Date;

  /** Expiry of the block; `null` for an indefinite (MEGA) block. */
  @Prop({ type: Date, default: null })
  until: Date | null;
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

  /** Active block, or absent/null when the user is not blocked. */
  @Prop({ type: UserBlock, default: undefined })
  blocked?: UserBlock | null;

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
// Periodic expiry check: `{ 'blocked.until': { $lte: now } }`.
// Sparse: unblocked users (no `blocked` subdocument) are not indexed.
UserSchema.index({ 'blocked.until': 1 }, { sparse: true });
UserSchema.index({ 'blocked.type': 1 }, { sparse: true });
