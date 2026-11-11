import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type OutdatedUsersSnapshotDocument = OutdatedUsersSnapshot & Document;

@Schema({
    collection: 'outdated_users_snapshots',
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
})
export class OutdatedUsersSnapshot {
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
    status: 'pending' | 'in_progress' | 'completed' | 'failed';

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

    @Prop({
        required: true,
        type: Number,
    })
    totalUsers: number;

    @Prop({
        type: Number,
        default: 0,
    })
    processedUsers: number;

    @Prop({
        type: [String],
        default: [],
    })
    userIds: string[];

    @Prop({
        type: {
            status: { $ne: 'DELETED' },
            lastSeen: { type: Date },
            updated: { type: Date },
        },
    })
    queryFilters?: Record<string, any>;

    @Prop()
    error?: string;

    @Prop({
        index: true,
    })
    updatedAt: Date;
}

export const OutdatedUsersSnapshotSchema =
    SchemaFactory.createForClass(OutdatedUsersSnapshot);

// Composite index for querying pending snapshots efficiently
OutdatedUsersSnapshotSchema.index({ status: 1, createdAt: -1 });
// Index for finding snapshots by jobId and status
OutdatedUsersSnapshotSchema.index({ jobId: 1, status: 1 });
// Index for cleanup: old completed/failed snapshots
OutdatedUsersSnapshotSchema.index({ status: 1, completedAt: 1 });
