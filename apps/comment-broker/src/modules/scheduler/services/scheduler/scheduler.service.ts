import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import moment from 'moment';

import { minutes } from '../../../../utils/time';
import { wait } from '../../../../utils/wait';
import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

@Injectable()
export class SchedulerService implements OnModuleDestroy {
  // #region Properties (2)

  private readonly backwardMs = minutes(1, 'MS');
  // 3 hours
  private readonly logger = new Logger(SchedulerService.name);
  private checkInterval?: NodeJS.Timeout;
  private checkTask?: Promise<void>;
  private shuttingDown = false;

  // #endregion Properties (2)

  // #region Constructors (1)

  constructor(
    private daoService: DaoService,
    private disqusFetcherService: DisqusFetcherService,
    private commentManager: CommentManagerService,
    private redisCacheService: RedisCacheService,
  ) {
    this.setup();
  }

  public async onModuleDestroy() {
    this.shuttingDown = true;
    clearInterval(this.checkInterval);
    await this.checkTask;
  }

  // #endregion Constructors (1)

  // #region Private Methods (2)

  private async checkComments(backwardMs: number, backwardMsMultiplier = 1.5) {
    const watchedForums = await this.daoService.getActiveWatchedForums();
    this.logger.log(
      `Scheduler ticked, watched forums: ${watchedForums
        .map((f) => f.name)
        .join(',')}`,
    );
    const waitTime = this.backwardMs / watchedForums.length;
    await Promise.all(
      watchedForums.map(async (forum, index) => {
        await wait(waitTime * index);
        if (this.shuttingDown) return;
        const fromTime = moment()
          .subtract(backwardMs * backwardMsMultiplier, 'milliseconds')
          .toDate();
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

  private runCommentCheck() {
    if (this.shuttingDown || this.checkTask) return this.checkTask;

    this.checkTask = this.checkComments(this.backwardMs).finally(() => {
      this.checkTask = undefined;
    });
    return this.checkTask;
  }

  private async setup() {
    let processed = 0;
    this.logger.log(`Start backfilling of comments from database...`);

    for await (const comment of this.daoService
      .getLatestComments(moment().subtract(5, 'hours').toDate())
      .cursor()) {
      await this.redisCacheService.addCommentKeyToCache(
        comment.comment.disqusId,
      );
      ++processed;
    }

    this.logger.log(`Backfilled comments from database: ${processed}`);

    if (this.shuttingDown) return;
    this.checkInterval = setInterval(
      () => this.runCommentCheck(),
      this.backwardMs,
    );
    await this.runCommentCheck();
  }

  // #endregion Private Methods (2)
}
