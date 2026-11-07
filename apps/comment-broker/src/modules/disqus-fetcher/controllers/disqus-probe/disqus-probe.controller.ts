import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import moment from 'moment';

import { DisqusFetcherService } from '../../services/disqus-fetcher/disqus-fetcher.service';

@ApiTags('Disqus Probe')
@Controller('disqus-probe')
export class DisqusProbeController {
  // #region Constructors (1)

  constructor(private readonly disqusFetcherService: DisqusFetcherService) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  @Get('fetch-from-disqus/:forumId')
  public async fetchCopmmentsFromAllWathcedForums(
    @Param('forumId') forumId: string,
    @Query('minutes') minutes: number,
  ): ReturnType<DisqusFetcherService['getLatestCommentFromForum']> {
    return await this.disqusFetcherService.getLatestCommentFromForum(
      forumId,
      moment().subtract(minutes, 'minutes').toDate(),
    );
  }

  // #endregion Public Methods (1)
}
