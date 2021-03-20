import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { LiveStreamService } from 'src/modules/scheduler/services/live-stream/live-stream.service';

@Controller('status')
@ApiTags('status')
export class StatusController {
  // #region Constructors (1)

  constructor(private readonly liveStreamService: LiveStreamService) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  @Get('live-streams')
  public getLiveStreams() {
    return {
      count: this.liveStreamService.activeThreads.length,
      threads: this.liveStreamService.activeThreads.map((t) => ({
        threadId: t.threadId,
        forumId: t.forumId,
      })),
    };
  }

  // #endregion Public Methods (1)
}
