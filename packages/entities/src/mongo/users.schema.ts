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

/** Activity of a user on one forum under one name: `abf[forumId][nameKey]`. */
export type UserForumNameActivity = {
  /** Display name. */
  d: string;
  /** User name. */
  u: string;
  /** Comment count. */
  c: number;
  /** Last activity. */
  la: Date;
};

export type UserActivityByForum = Record<string, Record<string, UserForumNameActivity>>;

/** Comment counts per hour bucket (Unix time key) and forum. */
export type UserHourlyStatistics = Record<string, Record<string, number>>;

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

  /** Active tiered Disqus block, or absent/null when not blocked. */
  @Prop({ type: UserBlock, default: undefined })
  disqusBlocked?: UserBlock | null;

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
  abf: UserActivityByForum;

  @Prop({ type: 'object' })
  hs: UserHourlyStatistics;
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
// Periodic expiry check: `{ 'disqusBlocked.until': { $lte: now } }`.
// Sparse: users without a `disqusBlocked` subdocument are not indexed.
UserSchema.index({ 'disqusBlocked.until': 1 }, { sparse: true });
UserSchema.index({ 'disqusBlocked.type': 1 }, { sparse: true });
