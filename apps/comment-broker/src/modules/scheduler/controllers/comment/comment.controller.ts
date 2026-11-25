import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { LiveStreamsResponseDto } from '../../entities/live-stream-response.dto';
import { LiveStreamService } from '../../services/live-stream/live-stream.service';

@Controller('comment')
@ApiTags('Comment')
export class CommentController {
  constructor(private readonly liveStreamService: LiveStreamService) {}

  @Get('live-streams')
  @ApiOperation({
    summary: 'List all currently active live-streamed Disqus threads',
  })
  @ApiOkResponse({ type: LiveStreamsResponseDto })
  public getLiveStreams(): LiveStreamsResponseDto {
    return {
      count: this.liveStreamService.streamStore.streamInfo.length,
      threads: this.liveStreamService.streamStore.streamInfo,
    };
  }
}
