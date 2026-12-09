import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import moment from 'moment';

import { DisqusFetcherService } from '../../services/disqus-fetcher/disqus-fetcher.service';

@ApiTags('Disqus Probe')
@Controller('disqus-probe')
export class DisqusProbeController {
  constructor(private readonly disqusFetcherService: DisqusFetcherService) {}

  @Get('fetch-from-disqus/:forumId')
  @ApiOperation({ summary: 'Fetch recent posts from a Disqus forum' })
  @ApiParam({ name: 'forumId', description: 'Disqus forum identifier' })
  @ApiQuery({
    name: 'minutes',
    description: 'How many minutes back to fetch posts',
    type: Number,
  })
  @ApiOkResponse({
    description: 'Array of Disqus posts from the last N minutes',
  })
  public async fetchCopmmentsFromAllWathcedForums(
    @Param('forumId') forumId: string,
    @Query('minutes') minutes: number,
  ): ReturnType<DisqusFetcherService['getLatestCommentFromForum']> {
    return await this.disqusFetcherService.getLatestCommentFromForum(
      forumId,
      moment().subtract(minutes, 'minutes').toDate(),
    );
  }
}
