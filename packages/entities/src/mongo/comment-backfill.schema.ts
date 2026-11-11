import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type BackfillProgressDocument = BackfillProgress & Document;

@Schema({
  collection: 'backfill_progress',
  timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
})
export class BackfillProgress {
  @Prop({
    required: true,
    unique: true,
    index: true,
  })
    jobId: string;

  @Prop({
    required: true,
    index: true,
  })
    status: 'counting' | 'started' | 'in_progress' | 'completed' | 'failed' | 'cancelled';

  @Prop({
    required: true,
  })
    startedAt: Date;

  @Prop()
    completedAt?: Date;

  @Prop({
    required: true,
    type: Number,
  })
    checkHours: number;

  @Prop({
    type: Number,
    default: null,
  })
    total: number | null;

  @Prop({
    type: Number,
    default: 0,
  })
    processed: number;

  @Prop({
    type: Number,
    default: 0,
  })
    updated: number;

  @Prop({
    type: Number,
    default: 0,
  })
    failed: number;

  @Prop()
    error?: string;

  @Prop({
    index: true,
  })
    createdAt: Date;

  @Prop({
    index: true,
  })
    updatedAt: Date;
}

export const BackfillProgressSchema = SchemaFactory.createForClass(BackfillProgress);

// Composite index for querying recent runs by status
BackfillProgressSchema.index({ createdAt: -1, status: 1 });
// Index for finding active or incomplete runs
BackfillProgressSchema.index({ status: 1, completedAt: 1 });
