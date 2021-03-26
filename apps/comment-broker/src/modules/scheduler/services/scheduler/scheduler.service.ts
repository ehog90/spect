import { Injectable, Logger } from '@nestjs/common';
import * as moment from 'moment';
import { CommentManagerService } from 'src/modules/message-broker/comment-manager/comment-manager.service';
import { DisqusFetcherService } from 'src/modules/disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { wait } from 'src/utils/wait';
import { Cron } from '@nestjs/schedule';
import { hours, minutes } from 'src/utils/time';
import { CommentsTtl } from 'src/modules/mongo/entities/comment';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';

@Injectable()
export class SchedulerService {
  // #region Properties (4)

  private readonly backwardCronMs = hours(3, 'MS');
  private readonly backwardMs = minutes(1, 'MS');
  // 3 hours
  private readonly logger = new Logger(SchedulerService.name);

  private schedulerTimer: NodeJS.Timer;

  // #endregion Properties (4)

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

  // #region Public Methods (1)

  @Cron('0 */3 * * *')
  public async cronSafePeriod() {
    this.checkComments(this.backwardCronMs, 1.1);
  }

  // #endregion Public Methods (1)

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
      moment().subtract(5, 'hours').toDate(),
    );
    for (let comment of comments) {
      await this.redisCacheService.addCommentKeyToCache(
        comment.comment.disqusId,
      );
    }

    this.logger.log(`Backfilled comments from database: ${comments.length}`);

    this.schedulerTimer = setInterval(
      () => this.checkComments(this.backwardMs),
      this.backwardMs,
    );
    this.checkComments(this.backwardMs);
  }

  // #endregion Private Methods (2)
}
