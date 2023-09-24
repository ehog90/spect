import { Injectable, Logger } from '@nestjs/common';
import moment from 'moment';

import { minutes } from '../../../../utils/time';
import { wait } from '../../../../utils/wait';
import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

@Injectable()
export class SchedulerService {
  // #region Properties (2)

  private readonly backwardMs = minutes(1, 'MS');
  // 3 hours
  private readonly logger = new Logger(SchedulerService.name);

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
    watchedForums.forEach(async (forum, index) => {
      await wait(waitTime * index);
      const fromTime = moment()
        .subtract(backwardMs * backwardMsMultiplier, 'milliseconds')
        .toDate();
      const comments =
        await this.disqusFetcherService.getLatestCommentFromForum(
          forum.disqusId,
          fromTime,
        );
      for (const comment of comments) {
        await this.commentManager.addCommentFromRest(comment);
      }
    });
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

    setInterval(() => this.checkComments(this.backwardMs), this.backwardMs);
    this.checkComments(this.backwardMs);
  }

  // #endregion Private Methods (2)
}
