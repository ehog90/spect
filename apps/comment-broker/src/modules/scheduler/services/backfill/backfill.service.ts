import { DisqusComment } from '@ehog90/spect-entities';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'crypto';

import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import {
  BackfillProgressMessage,
  BackfillProgressStatus,
  KafkaProducerService,
} from '../../../kafka/services/kafka-producer/kafka-producer.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { CommentDataService } from '../../../mongo/services/comment-data.service';
import { WatchedForumDataService } from '../../../mongo/services/watched-forum-data.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import {
  BackfillCurrentStatus,
  BackfillStarted,
} from '../../entities/backfill-status';

@Injectable()
export class BackfillService {
  private readonly logger = new Logger(BackfillService.name);
  private running = false;
  private lastProgress: BackfillProgressMessage | null = null;
  // Serializes Kafka publishes so progress messages are emitted in order.
  private publishQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly commentData: CommentDataService,
    private readonly watchedForumData: WatchedForumDataService,
    private readonly fetcherService: DisqusFetcherService,
    private readonly commentManagerService: CommentManagerService,
    private readonly redisCacheService: RedisCacheService,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  public get isRunning(): boolean {
    return this.running;
  }

  public getStatus(): BackfillCurrentStatus {
    return { running: this.running, progress: this.lastProgress };
  }

  // Returns as soon as the backfill is accepted; the work continues in the background.
  public start(hours: number): BackfillStarted {
    if (!Number.isFinite(hours) || hours <= 0) {
      throw new BadRequestException(
        '`hours` must be a positive number of hours',
      );
    }
    if (this.running) {
      throw new ConflictException('A backfill is already in progress');
    }
    this.running = true;

    const startTime = new Date();
    const maxHours = this.redisCacheService.commentExpirationTimeoutSec / 3600;
    const lookbackHours = Math.min(hours, maxHours);
    if (lookbackHours < hours) {
      this.logger.warn(
        `⚠️ Requested ${hours}h exceeds the ${maxHours}h comment cache window, clamping`,
      );
    }
    const earliestTime = new Date(
      startTime.getTime() - lookbackHours * 60 * 60 * 1000,
    );
    const backfillId = randomUUID();
    this.logger.log(
      `🚀 Backfill ${backfillId} started for ${lookbackHours} hours`,
    );

    void this.run(backfillId, lookbackHours, startTime, earliestTime);
    return new BackfillStarted(backfillId, startTime, earliestTime);
  }

  private async run(
    backfillId: string,
    hours: number,
    startTime: Date,
    earliestTime: Date,
  ): Promise<void> {
    const progress: BackfillProgressMessage = {
      backfillId,
      status: 'started',
      hours,
      startedAt: startTime.toISOString(),
      earliestTime: earliestTime.toISOString(),
      updatedAt: startTime.toISOString(),
      finishedAt: null,
      forumsTotal: 0,
      forumsCompleted: 0,
      totalComments: 0,
      forums: [],
      error: null,
    };
    this.lastProgress = progress;
    this.report(progress, 'started');

    try {
      const watchedForums =
        await this.watchedForumData.getActiveWatchedForums();
      progress.forums = watchedForums.map((forum) => ({
        forumId: forum.disqusId,
        count: 0,
        completed: false,
      }));
      progress.forumsTotal = progress.forums.length;
      this.report(progress, 'in_progress');

      await this.redisCacheService.cacheCommentKeysFrom(
        this.commentData
          .getLatestComments(this.redisCacheService.commentCacheWindowStart())
          .cursor(),
      );

      await Promise.all(
        watchedForums.map(async (forum, index) => {
          const comments = await this.fetcherService.getLatestCommentFromForum(
            forum.disqusId,
            earliestTime,
          );
          this.logger.log(
            `📥 Obtained comments for ${forum.name}: ${comments.length}`,
          );
          await this.commentManagerService.bulkAddComments(
            comments.map((c) => DisqusComment.fromRestPost(c)),
          );
          progress.forums[index].count = comments.length;
          progress.forums[index].completed = true;
          progress.forumsCompleted++;
          progress.totalComments += comments.length;
          this.report(progress, 'in_progress');
        }),
      );

      progress.finishedAt = new Date().toISOString();
      this.report(progress, 'completed');
      this.logger.log(
        `✅ Backfill ${backfillId} is done: ${progress.totalComments} comments`,
      );
    } catch (error) {
      progress.finishedAt = new Date().toISOString();
      progress.error = error instanceof Error ? error.message : String(error);
      this.report(progress, 'failed');
      this.logger.error(`❌ Backfill ${backfillId} failed: ${progress.error}`);
    } finally {
      this.running = false;
    }
  }

  // Snapshots the progress synchronously and publishes it without ever failing the backfill.
  private report(
    progress: BackfillProgressMessage,
    status: BackfillProgressStatus,
  ) {
    progress.status = status;
    progress.updatedAt = new Date().toISOString();
    const snapshot: BackfillProgressMessage = {
      ...progress,
      forums: progress.forums.map((f) => ({ ...f })),
    };
    this.publishQueue = this.publishQueue
      .then(() => this.kafkaProducer.publishBackfillProgress(snapshot))
      .catch((error) =>
        this.logger.error(`❌ Failed to publish backfill progress: ${error}`),
      );
  }
}
