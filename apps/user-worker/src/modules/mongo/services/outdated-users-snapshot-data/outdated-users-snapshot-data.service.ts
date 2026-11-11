import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Document } from 'mongoose';
import { OutdatedUsersSnapshot } from '@ehog90/spect-entities';

@Injectable()
export class OutdatedUsersSnapshotDataService implements OnModuleInit {
  private readonly logger = new Logger(OutdatedUsersSnapshotDataService.name);

  constructor(
    @InjectModel(OutdatedUsersSnapshot.name)
    private snapshotModel: Model<OutdatedUsersSnapshot & Document>,
  ) {}

  public async onModuleInit(): Promise<void> {
    try {
      this.logger.log('🛠️ Ensuring OutdatedUsersSnapshot indices...');
      const startedAt = Date.now();
      await this.snapshotModel.collection.createIndex({
        status: 1,
        createdAt: -1,
      });
      await this.snapshotModel.collection.createIndex({
        jobId: 1,
        status: 1,
      });
      await this.snapshotModel.collection.createIndex({
        status: 1,
        completedAt: 1,
      });
      this.logger.log(
        `✅ OutdatedUsersSnapshot indices ready in ${Date.now() - startedAt}ms`,
      );
    } catch (error) {
      this.logger.warn(
        `⚠️ Could not ensure OutdatedUsersSnapshot indices: ${error}`,
      );
    }
  }

  public async createSnapshot(
    snapshotId: string,
    jobId: string,
    userIds: string[],
    checkHours: number,
    queryFilters?: Record<string, any>,
  ): Promise<OutdatedUsersSnapshot & Document> {
    try {
      this.logger.log(
        `📸 Creating snapshot: snapshotId=${snapshotId}, jobId=${jobId}, userCount=${userIds.length}, checkHours=${checkHours}`,
      );
      const snapshot = await this.snapshotModel.create({
        snapshotId,
        jobId,
        status: 'pending',
        createdAt: new Date(),
        checkHours,
        totalUsers: userIds.length,
        processedUsers: 0,
        userIds,
        queryFilters,
      });
      this.logger.log(
        `✅ Snapshot created: ${snapshotId} with ${userIds.length} users`,
      );
      return snapshot;
    } catch (error) {
      this.logger.error(`❌ Failed to create snapshot ${snapshotId}: ${error}`);
      throw error;
    }
  }

  public async updateProcessingStatus(
    snapshotId: string,
    processedUsers: number,
    newStatus?: 'pending' | 'in_progress' | 'completed' | 'failed',
  ): Promise<OutdatedUsersSnapshot & Document> {
    try {
      this.logger.debug(
        `📊 Updating snapshot: snapshotId=${snapshotId}, processedUsers=${processedUsers}, status=${newStatus || 'unchanged'}`,
      );
      const update: Record<string, any> = {
        processedUsers,
      };
      if (newStatus) {
        update.status = newStatus;
      }
      const snapshot = await this.snapshotModel.findOneAndUpdate(
        { snapshotId },
        { $set: update },
        { new: true },
      );
      if (!snapshot) {
        this.logger.warn(`⚠️ Snapshot not found for update: ${snapshotId}`);
      }
      return snapshot;
    } catch (error) {
      this.logger.error(
        `❌ Failed to update snapshot ${snapshotId}: ${error}`,
      );
      throw error;
    }
  }

  public async markCompleted(snapshotId: string): Promise<OutdatedUsersSnapshot & Document> {
    try {
      const snapshot = await this.snapshotModel.findOne({ snapshotId });
      const processed = snapshot?.processedUsers || 0;
      const total = snapshot?.totalUsers || 0;
      this.logger.log(
        `✅ Marking snapshot completed: snapshotId=${snapshotId}, processed=${processed}/${total}`,
      );
      const updated = await this.snapshotModel.findOneAndUpdate(
        { snapshotId },
        {
          $set: {
            status: 'completed',
            completedAt: new Date(),
          },
        },
        { new: true },
      );
      if (!updated) {
        this.logger.warn(`⚠️ Snapshot not found for completion: ${snapshotId}`);
      }
      return updated;
    } catch (error) {
      this.logger.error(
        `❌ Failed to mark snapshot completed ${snapshotId}: ${error}`,
      );
      throw error;
    }
  }

  public async markFailed(
    snapshotId: string,
    error: string,
  ): Promise<OutdatedUsersSnapshot & Document> {
    try {
      this.logger.warn(
        `🛑 Marking snapshot failed: snapshotId=${snapshotId}, error=${error}`,
      );
      const snapshot = await this.snapshotModel.findOneAndUpdate(
        { snapshotId },
        {
          $set: {
            status: 'failed',
            completedAt: new Date(),
            error,
          },
        },
        { new: true },
      );
      if (!snapshot) {
        this.logger.warn(`⚠️ Snapshot not found for failure: ${snapshotId}`);
      }
      return snapshot;
    } catch (error) {
      this.logger.error(
        `❌ Failed to mark snapshot failed ${snapshotId}: ${error}`,
      );
      throw error;
    }
  }

  public async findPendingSnapshots(
    limit: number = 10,
  ): Promise<(OutdatedUsersSnapshot & Document)[]> {
    try {
      this.logger.debug(`🔍 Finding pending snapshots (limit=${limit})`);
      const snapshots = await this.snapshotModel
        .find({ status: 'pending' })
        .sort({ createdAt: 1 })
        .limit(limit)
        .lean();
      this.logger.log(`📋 Found ${snapshots.length} pending snapshots`);
      return snapshots as (OutdatedUsersSnapshot & Document)[];
    } catch (error) {
      this.logger.error(`❌ Failed to find pending snapshots: ${error}`);
      throw error;
    }
  }

  public async findByJobId(
    jobId: string,
    status?: 'pending' | 'in_progress' | 'completed' | 'failed',
  ): Promise<(OutdatedUsersSnapshot & Document)[]> {
    try {
      const query: Record<string, any> = { jobId };
      if (status) {
        query.status = status;
      }
      this.logger.debug(
        `🔍 Finding snapshots by jobId: ${jobId}, status=${status || 'any'}`,
      );
      const snapshots = await this.snapshotModel
        .find(query)
        .sort({ createdAt: 1 })
        .lean();
      this.logger.log(
        `✅ Found ${snapshots.length} snapshots for jobId=${jobId}`,
      );
      return snapshots as (OutdatedUsersSnapshot & Document)[];
    } catch (error) {
      this.logger.error(
        `❌ Failed to find snapshots for jobId ${jobId}: ${error}`,
      );
      throw error;
    }
  }

  public async findBySnapshotId(
    snapshotId: string,
  ): Promise<(OutdatedUsersSnapshot & Document) | null> {
    try {
      this.logger.debug(`🔍 Finding snapshot: ${snapshotId}`);
      const snapshot = await this.snapshotModel
        .findOne({ snapshotId })
        .lean();
      if (!snapshot) {
        this.logger.debug(`⚠️ Snapshot not found: ${snapshotId}`);
      }
      return snapshot as OutdatedUsersSnapshot & Document;
    } catch (error) {
      this.logger.error(
        `❌ Failed to find snapshot ${snapshotId}: ${error}`,
      );
      throw error;
    }
  }

  public async deleteOldSnapshots(beforeDate: Date): Promise<number> {
    try {
      this.logger.log(
        `🗑️ Deleting old snapshots before: ${beforeDate.toISOString()}`,
      );
      const result = await this.snapshotModel.deleteMany({
        status: { $in: ['completed', 'failed'] },
        completedAt: { $lt: beforeDate },
      });
      this.logger.log(
        `✅ Deleted ${result.deletedCount} old snapshots`,
      );
      return result.deletedCount;
    } catch (error) {
      this.logger.error(`❌ Failed to delete old snapshots: ${error}`);
      throw error;
    }
  }

  public async getStats(jobId?: string): Promise<{
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
    failed: number;
    avgProcessed: number;
  }> {
    try {
      this.logger.debug(
        `📊 Calculating snapshot stats${jobId ? ` for jobId=${jobId}` : ''}`,
      );
      const match: Record<string, any> = {};
      if (jobId) {
        match.jobId = jobId;
      }
      const [stats] = await this.snapshotModel.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            pending: {
              $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
            },
            inProgress: {
              $sum: {
                $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0],
              },
            },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
            },
            failed: {
              $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] },
            },
            avgProcessed: { $avg: '$processedUsers' },
          },
        },
      ]);
      this.logger.log(
        `📊 Snapshot stats: total=${stats?.total || 0}, pending=${stats?.pending || 0}, inProgress=${stats?.inProgress || 0}, completed=${stats?.completed || 0}, failed=${stats?.failed || 0}, avgProcessed=${Math.round(stats?.avgProcessed || 0)}`,
      );
      return {
        total: stats?.total || 0,
        pending: stats?.pending || 0,
        inProgress: stats?.inProgress || 0,
        completed: stats?.completed || 0,
        failed: stats?.failed || 0,
        avgProcessed: Math.round(stats?.avgProcessed || 0),
      };
    } catch (error) {
      this.logger.error(`❌ Failed to calculate snapshot stats: ${error}`);
      throw error;
    }
  }
}
