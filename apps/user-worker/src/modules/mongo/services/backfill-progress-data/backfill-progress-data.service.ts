import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Document } from 'mongoose';
import { BackfillProgress } from '@ehog90/spect-entities';

@Injectable()
export class BackfillProgressDataService implements OnModuleInit {
  private readonly logger = new Logger(BackfillProgressDataService.name);

  constructor(
    @InjectModel(BackfillProgress.name)
    private backfillProgressModel: Model<BackfillProgress & Document>,
  ) {}

  public async onModuleInit(): Promise<void> {
    try {
      this.logger.log('🛠️ Ensuring BackfillProgress indices...');
      const startedAt = Date.now();
      await this.backfillProgressModel.collection.createIndex({
        createdAt: -1,
        status: 1,
      });
      await this.backfillProgressModel.collection.createIndex({
        status: 1,
        completedAt: 1,
      });
      this.logger.log(
        `✅ BackfillProgress indices ready in ${Date.now() - startedAt}ms`,
      );
    } catch (error) {
      this.logger.warn(
        `⚠️ Could not ensure BackfillProgress indices: ${error}`,
      );
    }
  }

  public async createJob(
    jobId: string,
    checkHours: number,
  ): Promise<BackfillProgress & Document> {
    try {
      this.logger.log(
        `📝 Creating backfill job: jobId=${jobId}, checkHours=${checkHours}`,
      );
      const job = await this.backfillProgressModel.create({
        jobId,
        status: 'counting',
        startedAt: new Date(),
        checkHours,
        total: null,
        processed: 0,
        updated: 0,
        failed: 0,
      });
      this.logger.log(`✅ Backfill job created: ${jobId}`);
      return job;
    } catch (error) {
      this.logger.error(`❌ Failed to create backfill job ${jobId}: ${error}`);
      throw error;
    }
  }

  public async updateProgress(
    jobId: string,
    updates: {
      status?: string;
      total?: number | null;
      processed?: number;
      updated?: number;
      failed?: number;
    },
  ): Promise<BackfillProgress & Document> {
    try {
      this.logger.debug(
        `📊 Updating backfill progress: jobId=${jobId}, updates=${JSON.stringify(updates)}`,
      );
      const job = await this.backfillProgressModel.findOneAndUpdate(
        { jobId },
        { $set: updates },
        { new: true },
      );
      if (!job) {
        this.logger.warn(`⚠️ Backfill job not found for update: ${jobId}`);
      }
      return job;
    } catch (error) {
      this.logger.error(
        `❌ Failed to update backfill progress ${jobId}: ${error}`,
      );
      throw error;
    }
  }

  public async markCompleted(
    jobId: string,
    finalCounts: {
      processed: number;
      updated: number;
      failed: number;
    },
  ): Promise<BackfillProgress & Document> {
    try {
      this.logger.log(
        `✅ Marking backfill completed: jobId=${jobId}, processed=${finalCounts.processed}, updated=${finalCounts.updated}, failed=${finalCounts.failed}`,
      );
      const job = await this.backfillProgressModel.findOneAndUpdate(
        { jobId },
        {
          $set: {
            status: 'completed',
            completedAt: new Date(),
            ...finalCounts,
          },
        },
        { new: true },
      );
      if (!job) {
        this.logger.warn(`⚠️ Backfill job not found for completion: ${jobId}`);
      }
      return job;
    } catch (error) {
      this.logger.error(
        `❌ Failed to mark backfill completed ${jobId}: ${error}`,
      );
      throw error;
    }
  }

  public async markFailed(
    jobId: string,
    error: string,
  ): Promise<BackfillProgress & Document> {
    try {
      this.logger.warn(
        `🛑 Marking backfill failed: jobId=${jobId}, error=${error}`,
      );
      const job = await this.backfillProgressModel.findOneAndUpdate(
        { jobId },
        {
          $set: {
            status: 'failed',
            completedAt: new Date(),
            error,
          },
        },
        { new: true },
      );
      if (!job) {
        this.logger.warn(`⚠️ Backfill job not found for failure: ${jobId}`);
      }
      return job;
    } catch (error) {
      this.logger.error(`❌ Failed to mark backfill failed ${jobId}: ${error}`);
      throw error;
    }
  }

  public async markCancelled(
    jobId: string,
  ): Promise<BackfillProgress & Document> {
    try {
      this.logger.log(`🛑 Marking backfill cancelled: jobId=${jobId}`);
      const job = await this.backfillProgressModel.findOneAndUpdate(
        { jobId },
        {
          $set: {
            status: 'cancelled',
            completedAt: new Date(),
          },
        },
        { new: true },
      );
      if (!job) {
        this.logger.warn(
          `⚠️ Backfill job not found for cancellation: ${jobId}`,
        );
      }
      return job;
    } catch (error) {
      this.logger.error(
        `❌ Failed to mark backfill cancelled ${jobId}: ${error}`,
      );
      throw error;
    }
  }

  public async findByJobId(
    jobId: string,
  ): Promise<(BackfillProgress & Document) | null> {
    try {
      this.logger.debug(`🔍 Finding backfill job: ${jobId}`);
      const job = await this.backfillProgressModel.findOne({ jobId }).lean();
      if (!job) {
        this.logger.debug(`⚠️ Backfill job not found: ${jobId}`);
      }
      return job as BackfillProgress & Document;
    } catch (error) {
      this.logger.error(`❌ Failed to find backfill job ${jobId}: ${error}`);
      throw error;
    }
  }

  public async findRecentByStatus(
    status:
      | 'counting'
      | 'started'
      | 'in_progress'
      | 'completed'
      | 'failed'
      | 'cancelled',
    limit: number = 10,
    daysBack: number = 7,
  ): Promise<(BackfillProgress & Document)[]> {
    try {
      const cutoffDate = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);
      this.logger.debug(
        `🔍 Finding recent backfill jobs: status=${status}, limit=${limit}, daysBack=${daysBack}`,
      );
      const jobs = await this.backfillProgressModel
        .find({
          status,
          createdAt: { $gte: cutoffDate },
        })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
      this.logger.debug(
        `✅ Found ${jobs.length} backfill jobs with status=${status}`,
      );
      return jobs as (BackfillProgress & Document)[];
    } catch (error) {
      this.logger.error(
        `❌ Failed to find recent backfill jobs (status=${status}): ${error}`,
      );
      throw error;
    }
  }

  public async findActiveRuns(): Promise<(BackfillProgress & Document)[]> {
    try {
      this.logger.debug(`🔍 Finding active backfill runs`);
      const runs = await this.backfillProgressModel
        .find({
          status: { $in: ['counting', 'started', 'in_progress'] },
          completedAt: { $exists: false },
        })
        .sort({ createdAt: -1 })
        .lean();
      this.logger.log(`📋 Found ${runs.length} active backfill runs`);
      return runs as (BackfillProgress & Document)[];
    } catch (error) {
      this.logger.error(`❌ Failed to find active backfill runs: ${error}`);
      throw error;
    }
  }

  public async getStats(hours: number = 24): Promise<{
    total: number;
    completed: number;
    failed: number;
    inProgress: number;
  }> {
    try {
      const cutoffDate = new Date(Date.now() - hours * 60 * 60 * 1000);
      this.logger.debug(`📊 Calculating backfill stats for last ${hours}h`);
      const [stats] = await this.backfillProgressModel.aggregate([
        {
          $match: { createdAt: { $gte: cutoffDate } },
        },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
            },
            failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
            inProgress: {
              $sum: {
                $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0],
              },
            },
          },
        },
      ]);
      this.logger.log(
        `📊 Backfill stats: total=${stats?.total || 0}, completed=${stats?.completed || 0}, failed=${stats?.failed || 0}, inProgress=${stats?.inProgress || 0}`,
      );
      return {
        total: stats?.total || 0,
        completed: stats?.completed || 0,
        failed: stats?.failed || 0,
        inProgress: stats?.inProgress || 0,
      };
    } catch (error) {
      this.logger.error(
        `❌ Failed to calculate backfill stats (${hours}h): ${error}`,
      );
      throw error;
    }
  }
}
