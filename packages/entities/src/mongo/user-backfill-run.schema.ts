/* eslint-disable @typescript-eslint/indent -- conflicts with prettier on decorated class properties */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserBackfillRunDocument = UserBackfillRun & Document;

@Schema({
  collection: 'user_backfill_runs',
  timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
})
export class UserBackfillRun {
  @Prop({
    required: true,
    unique: true,
    index: true,
  })
  snapshotId: string;

  @Prop({
    required: true,
    index: true,
  })
  jobId: string;

  @Prop({
    required: true,
    index: true,
  })
  status: 'pending' | 'counting' | 'in_progress' | 'completed' | 'failed' | 'cancelled';

  @Prop({
    required: true,
  })
  createdAt: Date;

  @Prop()
  completedAt?: Date;

  @Prop({
    required: true,
    type: Number,
  })
  checkHours: number;

  // null while the run is still in the counting phase
  @Prop({
    type: Number,
    default: null,
  })
  totalUsers: number | null;

  @Prop({
    type: Number,
    default: 0,
  })
  processedUsers: number;

  @Prop({
    type: Number,
    default: 0,
  })
  updatedUsers: number;

  @Prop({
    type: Number,
    default: 0,
  })
  failedUsers: number;

  @Prop({
    type: [String],
    default: [],
  })
  userIds: string[];

  @Prop({
    type: Object,
  })
  queryFilters?: Record<string, unknown>;

  @Prop()
  error?: string;

  @Prop({
    index: true,
  })
  updatedAt: Date;
}

export const UserBackfillRunSchema = SchemaFactory.createForClass(UserBackfillRun);

// Composite index for querying pending/recent runs efficiently
UserBackfillRunSchema.index({ status: 1, createdAt: -1 });
// Index for finding runs by jobId and status
UserBackfillRunSchema.index({ jobId: 1, status: 1 });
// Index for finding active or incomplete runs and for cleanup of old completed/failed runs
UserBackfillRunSchema.index({ status: 1, completedAt: 1 });
