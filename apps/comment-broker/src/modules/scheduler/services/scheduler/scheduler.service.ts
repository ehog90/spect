import { Injectable, Logger } from '@nestjs/common';
import * as moment from 'moment';
import { CommentManagerService } from 'src/modules/message-broker/comment-manager/comment-manager.service';
import { DisqusFetcherService } from 'src/modules/disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { wait } from 'src/utils/wait';

@Injectable()
export class SchedulerService {
  // #region Properties (4)

  private readonly logger = new Logger(SchedulerService.name);
  private readonly scheduleMilliseconds = 60_000;
  private readonly safePeriod = this.scheduleMilliseconds * 1.3;

  private schedulerTimer: NodeJS.Timer;

  // #endregion Properties (4)

  // #region Constructors (1)

  constructor(
    private daoService: DaoService,
    private disqusFetcherService: DisqusFetcherService,
    private commentManager: CommentManagerService,
  ) {
    this.setup();
  }

  // #endregion Constructors (1)

  // #region Private Methods (2)

  private async onSchedulerTicked() {
    const watchedForums = await this.daoService.getActiveWatchedForums();
    this.logger.log(
      `Scheduler ticked, watched forums: ${watchedForums
        .map((f) => f.name)
        .join(',')}`,
    );
    const waitTime = this.scheduleMilliseconds / watchedForums.length;
    watchedForums.forEach(async (forum, index) => {
      await wait(waitTime * index);
      const fromTime = moment()
        .subtract(this.safePeriod, 'milliseconds')
        .toDate();
      const comments = await this.disqusFetcherService.getLatestCommentFromForum(
        forum.disqusId,
        fromTime,
      );
      for (const comment of comments) {
        await this.commentManager.addCommentFromRest(comment);
      }
    });
  }

  private async setup() {
    this.logger.log(`Start backfilling of comments from database...`);
    const comments = await this.daoService.getLatestComments(
      moment().subtract(30, 'minutes').toDate(),
    );
    this.logger.log(`Backfilled comments: ${comments.length}`);
    this.schedulerTimer = setInterval(
      () => this.onSchedulerTicked(),
      this.scheduleMilliseconds,
    );
    this.onSchedulerTicked();
  }

  // #endregion Private Methods (2)
}
