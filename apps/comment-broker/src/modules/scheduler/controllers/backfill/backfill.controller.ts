import { Controller, Get, HttpCode, HttpStatus, Query } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiConflictResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import {
  BackfillCurrentStatus,
  BackfillStarted,
} from '../../entities/backfill-status';
import { BackfillService } from '../../services/backfill/backfill.service';

@ApiTags('Comment')
@Controller('backfill')
export class BackfillController {
  constructor(private readonly backfillService: BackfillService) {}

  @Get('backfill')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Start a comment backfill for the given number of hours',
  })
  @ApiQuery({
    name: 'hours',
    description: 'Number of hours to backfill',
    type: Number,
  })
  @ApiAcceptedResponse({
    type: BackfillStarted,
    description:
      'Backfill accepted and running in the background. Progress is published to the `backfill_progress` Kafka topic.',
  })
  @ApiConflictResponse({ description: 'A backfill is already in progress' })
  public backfillForHours(@Query('hours') hours: number): BackfillStarted {
    return this.backfillService.start(Number(hours));
  }

  @Get('status')
  @ApiOperation({ summary: 'Get the current backfill status' })
  @ApiOkResponse({ type: BackfillCurrentStatus })
  public getStatus(): BackfillCurrentStatus {
    return this.backfillService.getStatus();
  }
}
