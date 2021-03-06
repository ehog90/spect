import { Injectable, Logger } from '@nestjs/common';
import * as moment from 'moment';
import { CommentDeduperService } from 'src/modules/comment-broker/comment-deduper/comment-deduper.service';
import { DisqusFetcherService } from 'src/modules/disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { wait } from 'src/utils/wait';

@Injectable()
export class SchedulerService {
  // #region Properties (3)

  private readonly logger = new Logger(SchedulerService.name);
  private readonly scheduleMilliseconds = 60_000;
  private readonly safePeriod = this.scheduleMilliseconds * 1.3;

  private schedulerTimer: NodeJS.Timer;

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(
    private daoService: DaoService,
    private disqusFetcherService: DisqusFetcherService,
    private commentBrokerService: CommentDeduperService,
  ) {
    this.logger.log(`Start backfilling of comments from database...`);
    this.daoService
      .getLatestComments(moment().subtract(30, 'minutes').toDate())
      .then((comments) => {
        this.logger.log(`Backfilled comments: ${comments.length}`);
        this.schedulerTimer = setInterval(
          () => this.onSchedulerTicked(),
          this.scheduleMilliseconds,
        );
        this.onSchedulerTicked();
      });
  }

  // #endregion Constructors (1)

  // #region Private Methods (1)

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
      this.logger.log(`Obtaining comments for ${forum.name}`);
      const fromTime = moment()
        .subtract(this.safePeriod, 'milliseconds')
        .toDate();
      const comments = await this.disqusFetcherService.getLatestCommentFromForum(
        forum.disqusId,
        fromTime,
      );
      for (const comment of comments) {
        await this.commentBrokerService.addComment(comment);
      }
      this.logger.log(`Comments for ${forum.name}: ${comments.length}`);
    });
  }

  // #endregion Private Methods (1)
}
