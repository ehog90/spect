import { DisqusComment } from '@ehog90/spect-entities';
import { Controller, Get, Logger, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import {
  BackfillStatus,
  BackfillStatusForForum,
} from '../../entities/backfill-status';

@ApiTags('Comment')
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
    private readonly redisCacheService: RedisCacheService,
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  @Get('backfill')
  public async backfillForHours(
    @Query('hours') hours: number,
  ): Promise<BackfillStatus> {
    this.logger.log(`🚀 Backfill process started for ${hours} hours`);
    const watchedForums = await this.dao.getActiveWatchedForums();
    const startDate = new Date();
    const maxHours = this.redisCacheService.commentExpirationTimeoutSec / 3600;
    const lookbackHours = Math.min(Number(hours), maxHours);
    if (lookbackHours < Number(hours)) {
      this.logger.warn(
        `⚠️ Requested ${hours}h exceeds the ${maxHours}h comment cache window, clamping`,
      );
    }
    const earliestTime = new Date(Date.now() - lookbackHours * 60 * 60 * 1000);
    await this.redisCacheService.cacheCommentKeysFrom(
      this.dao
        .getLatestComments(this.redisCacheService.commentCacheWindowStart())
        .cursor(),
    );
    const backfillStatusesForForum = await Promise.all(
      watchedForums.map(async (forum) => {
        const comments = await this.fetcherService.getLatestCommentFromForum(
          forum.disqusId,
          earliestTime,
        );
        this.logger.log(
          `📥 Obtained comments for ${forum.name}: ${comments.length}`,
        );
        const mappedComments = comments.map((c) =>
          DisqusComment.fromRestPost(c),
        );
        await this.commentManagerService.bulkAddComments(mappedComments);
        return new BackfillStatusForForum(forum.disqusId, comments.length);
      }),
    );
    this.logger.log(`✅ Backfill is done`);
    return new BackfillStatus(
      backfillStatusesForForum,
      startDate,
      earliestTime,
    );
  }

  // #endregion Public Methods (1)
}
