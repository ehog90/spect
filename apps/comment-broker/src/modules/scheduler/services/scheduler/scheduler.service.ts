import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { minutes } from '../../../../utils/time';
import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { CommentDataService } from '../../../mongo/services/comment-data.service';
import { WatchedForumDataService } from '../../../mongo/services/watched-forum-data.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

const COMMENT_CHECK_INTERVAL_MS = minutes(1, 'MS');
const COMMENT_LOOKBACK_MULTIPLIER = 1.5;

@Injectable()
export class SchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);
  private checkTask?: Promise<void>;
  private shuttingDown = false;

  constructor(
    private readonly commentData: CommentDataService,
    private readonly watchedForumData: WatchedForumDataService,
    private readonly disqusFetcherService: DisqusFetcherService,
    private readonly commentManager: CommentManagerService,
    private readonly redisCacheService: RedisCacheService,
  ) {}

  public async onModuleInit() {
    await this.backfillCommentCache();
    await this.checkForNewComments();
  }

  public async onModuleDestroy() {
    this.shuttingDown = true;
    await this.checkTask;
  }

  @Interval(COMMENT_CHECK_INTERVAL_MS)
  public checkForNewComments(): Promise<void> {
    if (this.shuttingDown) return Promise.resolve();
    if (this.checkTask) return this.checkTask;

    this.checkTask = this.checkComments()
      .catch((error) => {
        this.logger.error(`Failed to check comments: ${error}`);
      })
      .finally(() => {
        this.checkTask = undefined;
      });
    return this.checkTask;
  }

  private async checkComments() {
    const watchedForums = await this.watchedForumData.getActiveWatchedForums();
    this.logger.log(
      `Scheduler ticked, watched forums: ${watchedForums
        .map((f) => f.name)
        .join(',')}`,
    );
    const fromTime = new Date(
      Date.now() - COMMENT_CHECK_INTERVAL_MS * COMMENT_LOOKBACK_MULTIPLIER,
    );

    await Promise.all(
      watchedForums.map(async (forum) => {
        if (this.shuttingDown) return;
        const comments =
          await this.disqusFetcherService.getLatestCommentFromForum(
            forum.disqusId,
            fromTime,
          );
        for (const comment of comments) {
          if (this.shuttingDown) return;
          await this.commentManager.addCommentFromRest(comment);
        }
      }),
    );
  }

  private async backfillCommentCache() {
    this.logger.log(`🔄 Start backfilling of comments from database...`);
    const processed = await this.redisCacheService.cacheCommentKeysFrom(
      this.commentData
        .getLatestComments(this.redisCacheService.commentCacheWindowStart())
        .cursor(),
    );
    this.logger.log(`🗄️ Backfilled comments from database: ${processed}`);
  }
}
