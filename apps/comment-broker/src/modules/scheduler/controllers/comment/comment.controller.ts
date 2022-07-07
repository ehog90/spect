import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { LiveStreamService } from '../../services/live-stream/live-stream.service';

@Controller('comment')
@ApiTags('Comment')
export class CommentController {
  constructor(private readonly liveStreamService: LiveStreamService) {}

  @Get('live-streams')
  @ApiTags('Live Streams')
  public getLiveStreams() {
    return {
      count: this.liveStreamService.streamStore.streamInfo.length,
      threads: this.liveStreamService.streamStore.streamInfo,
    };
  }
}
