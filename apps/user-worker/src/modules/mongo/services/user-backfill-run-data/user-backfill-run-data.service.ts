import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserBackfillRun } from '@ehog90/spect-entities';
import { Document, Model } from 'mongoose';

export type UserBackfillRunStatus = UserBackfillRun['status'];

type RunCounts = {
  processedUsers: number;
  updatedUsers: number;
  failedUsers: number;
};

@Injectable()
export class UserBackfillRunDataService {
  private readonly logger = new Logger(UserBackfillRunDataService.name);

  constructor(
    @InjectModel(UserBackfillRun.name)
    private runModel: Model<UserBackfillRun & Document>,
  ) {}

  // Created before the outdated users are counted, so `totalUsers` is null and `userIds` empty until `markStarted`.
  public async createRun(
    snapshotId: string,
    jobId: string,
    checkHours: number,
  ): Promise<UserBackfillRun & Document> {
    try {
      this.logger.log(
        `📝 Creating backfill run: snapshotId=${snapshotId}, jobId=${jobId}, checkHours=${checkHours}`,
      );
      return await this.runModel.create({
        snapshotId,
        jobId,
        status: 'counting',
        createdAt: new Date(),
        checkHours,
        totalUsers: null,
        processedUsers: 0,
        updatedUsers: 0,
        failedUsers: 0,
        userIds: [],
      });
    } catch (error) {
      this.logger.error(
        `❌ Failed to create backfill run ${snapshotId}: ${error}`,
      );
      throw error;
    }
  }

  // The stored user list lets the run be resumed after a restart.
  public async markStarted(
    snapshotId: string,
    totalUsers: number,
    userIds: string[],
  ): Promise<UserBackfillRun & Document> {
    return this.update(
      snapshotId,
      { status: 'in_progress', totalUsers, userIds },
      'start',
    );
  }

  public async updateProgress(
    snapshotId: string,
    counts: RunCounts,
  ): Promise<UserBackfillRun & Document> {
    this.logger.debug(
      `📊 Updating backfill run: snapshotId=${snapshotId}, counts=${JSON.stringify(counts)}`,
    );
    return this.update(
      snapshotId,
      { status: 'in_progress', ...counts },
      'progress update',
    );
  }

  public async markCompleted(
    snapshotId: string,
    counts: RunCounts,
  ): Promise<UserBackfillRun & Document> {
    this.logger.log(
      `✅ Marking backfill run completed: snapshotId=${snapshotId}, processed=${counts.processedUsers}, updated=${counts.updatedUsers}, failed=${counts.failedUsers}`,
    );
    return this.update(
      snapshotId,
      { status: 'completed', completedAt: new Date(), ...counts },
      'completion',
    );
  }

  public async markFailed(
    snapshotId: string,
    error: string,
  ): Promise<UserBackfillRun & Document> {
    this.logger.warn(
      `🛑 Marking backfill run failed: snapshotId=${snapshotId}, error=${error}`,
    );
    return this.update(
      snapshotId,
      { status: 'failed', completedAt: new Date(), error },
      'failure',
    );
  }

  public async markCancelled(
    snapshotId: string,
  ): Promise<UserBackfillRun & Document> {
    this.logger.log(`🛑 Marking backfill run cancelled: ${snapshotId}`);
    return this.update(
      snapshotId,
      { status: 'cancelled', completedAt: new Date() },
      'cancellation',
    );
  }

  public async findBySnapshotId(
    snapshotId: string,
  ): Promise<(UserBackfillRun & Document) | null> {
    try {
      return (await this.runModel.findOne({ snapshotId }).lean()) as
        (UserBackfillRun & Document) | null;
    } catch (error) {
      this.logger.error(
        `❌ Failed to find backfill run ${snapshotId}: ${error}`,
      );
      throw error;
    }
  }

  public async findByJobId(
    jobId: string,
    status?: UserBackfillRunStatus,
  ): Promise<(UserBackfillRun & Document)[]> {
    try {
      const query: Record<string, unknown> = { jobId };
      if (status) {
        query.status = status;
      }
      return (await this.runModel
        .find(query)
        .sort({ createdAt: 1 })
        .lean()) as (UserBackfillRun & Document)[];
    } catch (error) {
      this.logger.error(
        `❌ Failed to find backfill runs for jobId ${jobId}: ${error}`,
      );
      throw error;
    }
  }

  public async findActiveRuns(): Promise<(UserBackfillRun & Document)[]> {
    try {
      const runs = await this.runModel
        .find({
          status: { $in: ['pending', 'counting', 'in_progress'] },
          completedAt: { $exists: false },
        })
        .sort({ createdAt: -1 })
        .lean();
      this.logger.log(`📋 Found ${runs.length} active backfill runs`);
      return runs as (UserBackfillRun & Document)[];
    } catch (error) {
      this.logger.error(`❌ Failed to find active backfill runs: ${error}`);
      throw error;
    }
  }

  public async deleteOldRuns(beforeDate: Date): Promise<number> {
    try {
      const result = await this.runModel.deleteMany({
        status: { $in: ['completed', 'failed', 'cancelled'] },
        completedAt: { $lt: beforeDate },
      });
      this.logger.log(`🗑️ Deleted ${result.deletedCount} old backfill runs`);
      return result.deletedCount;
    } catch (error) {
      this.logger.error(`❌ Failed to delete old backfill runs: ${error}`);
      throw error;
    }
  }

  public async getStats(hours: number = 24): Promise<{
    total: number;
    completed: number;
    failed: number;
    cancelled: number;
    inProgress: number;
  }> {
    try {
      const cutoffDate = new Date(Date.now() - hours * 60 * 60 * 1000);
      const count = (status: UserBackfillRunStatus) => ({
        $sum: { $cond: [{ $eq: ['$status', status] }, 1, 0] },
      });
      const [stats] = await this.runModel.aggregate([
        { $match: { createdAt: { $gte: cutoffDate } } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            completed: count('completed'),
            failed: count('failed'),
            cancelled: count('cancelled'),
            inProgress: count('in_progress'),
          },
        },
      ]);
      return {
        total: stats?.total || 0,
        completed: stats?.completed || 0,
        failed: stats?.failed || 0,
        cancelled: stats?.cancelled || 0,
        inProgress: stats?.inProgress || 0,
      };
    } catch (error) {
      this.logger.error(
        `❌ Failed to calculate backfill run stats (${hours}h): ${error}`,
      );
      throw error;
    }
  }

  private async update(
    snapshotId: string,
    fields: Partial<UserBackfillRun>,
    action: string,
  ): Promise<UserBackfillRun & Document> {
    try {
      const run = await this.runModel.findOneAndUpdate(
        { snapshotId },
        { $set: fields },
        { new: true },
      );
      if (!run) {
        this.logger.warn(
          `⚠️ Backfill run not found for ${action}: ${snapshotId}`,
        );
      }
      return run;
    } catch (error) {
      this.logger.error(
        `❌ Failed to update backfill run ${snapshotId} (${action}): ${error}`,
      );
      throw error;
    }
  }
}
