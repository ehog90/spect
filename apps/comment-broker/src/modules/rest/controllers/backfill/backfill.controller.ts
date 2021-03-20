import { Controller, Get, Logger, Query } from '@nestjs/common';
import * as moment from 'moment';
import { DisqusComment } from 'src/interfaces/shared/comment';
import { DisqusFetcherService } from 'src/modules/disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from 'src/modules/message-broker/comment-manager/comment-manager.service';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { wait } from 'src/utils/wait';
import { chunk } from 'lodash';
import { ApiTags } from '@nestjs/swagger';

@Controller('backfill')
export class BackfillController {
  // #region Properties (1)

  private readonly logger = new Logger(DisqusFetcherService.name);

  // #endregion Properties (1)

  // #region Constructors (1)

  constructor(
    private readonly dao: DaoService,
    private readonly fetcherService: DisqusFetcherService,
    private readonly commentManagerService: CommentManagerService,
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  @Get('backfill')
  @ApiTags('backfill')
  public async backfillForHours(@Query('hours') hours: number) {
    this.logger.log(`Backfill process started for ${hours} hours`);
    const watchedForums = await this.dao.getActiveWatchedForums();

    watchedForums.forEach(async (forum) => {
      const fromTime = moment().subtract(hours, 'hours').toDate();
      const comments = await this.fetcherService.getLatestCommentFromForum(
        forum.disqusId,
        fromTime,
      );
      this.logger.log('``');

      const existingComments = await this.dao.getExistingCommentsFromThese(
        comments.map((x) => x.id),
      );
      const newComments = comments.filter(
        (c) => !existingComments.find((x) => x.comment.disqusId === c.id),
      );
      this.logger.log(
        `Obtained comments for ${forum.name}: ${comments.length}, new: ${newComments.length}`,
      );
      const newCommentsMapped = newComments.map((c) =>
        DisqusComment.fromRestPost(c),
      );
      const chunkedComments = chunk(newCommentsMapped, 200);
      for (const chunked of chunkedComments) {
        this.logger.log(`chunk handling for ${forum.name}: ${chunked.length}`);
        this.commentManagerService.bulkAddComments(chunked);
        await wait(10_000);
      }
    });
  }

  // #endregion Public Methods (1)
}
