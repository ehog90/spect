import { Controller, Get, Query } from '@nestjs/common';
import * as moment from 'moment';
import { DisqusComment } from 'src/interfaces/shared/comment';
import { DisqusFetcherService } from 'src/modules/disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from 'src/modules/message-broker/comment-manager/comment-manager.service';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';

@Controller('backfill')
export class BackfillController {
  // #region Constructors (1)

  constructor(
    private readonly dao: DaoService,
    private readonly fetcherService: DisqusFetcherService,
    private readonly commentManagerService: CommentManagerService,
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  @Get('backfill')
  public async backfillForHours(@Query('hours') hours = 1) {
    const watchedForums = await this.dao.getActiveWatchedForums();

    watchedForums.forEach(async (forum) => {
      const fromTime = moment().subtract(hours, 'hours').toDate();
      const comments = await this.fetcherService.getLatestCommentFromForum(
        forum.disqusId,
        fromTime,
      );
      for (const comment of comments) {
        if (!(await this.dao.getSavedComment(comment.id))) {
          this.commentManagerService.addComment(
            DisqusComment.fromRestPost(comment),
          );
        }
      }
    });
  }

  // #endregion Public Methods (1)
}
