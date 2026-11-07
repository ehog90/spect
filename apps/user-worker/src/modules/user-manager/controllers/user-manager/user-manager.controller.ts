import { UserStatus } from '@ehog90/spect-entities/user';
import {
  BadRequestException,
  ConflictException,
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  HttpStatus,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import { DisqusUser } from '../../../disqus-fetcher/entities/user.types';
import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { UserManagerService } from '../../services/user-manager/user-manager.service';

@Controller('user-manager')
@ApiTags('User Management')
export class UserManagerController {
  // #region Constructors (1)

  constructor(
    public readonly userFetcher: UserFetcherService,
    private readonly userManager: UserManagerService,
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (2)

  @Get('get-disqus-status')
  public async getUserStatusFromDisqus(
    @Query('userId') userId: string,
  ): Promise<[UserStatus, DisqusUser]> {
    return await this.userFetcher.getUserInfo(userId);
  }

  @Get('update-one-user')
  public async updateOneUser(@Query('userId') userId: string) {
    await this.userManager.updateOneUser(userId);
  }

  @Post('check-outdated-users')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Refresh outdated users in the background',
    description:
      'Re-fetches from Disqus the users whose last update is too old (DELETED users are skipped), saves them, and updates the Redis cache. Users seen in the last 30 days are outdated after `hours`; users last seen 30-180 days ago after 7 days; users last seen over 180 days ago (or never) after 30 days. A tier never refreshes more often than `hours`. Returns immediately. Only one run can be active across all replicas.',
  })
  @ApiQuery({
    name: 'hours',
    required: false,
    type: Number,
    description:
      'Recently seen users not updated within this many hours are outdated. Minimum 1.',
    example: 24,
  })
  @ApiAcceptedResponse({
    description: 'The check was started in the background.',
  })
  @ApiBadRequestResponse({
    description: 'hours is not an integer of at least 1.',
  })
  @ApiConflictResponse({ description: 'A check is already running.' })
  public async triggerOutdatedUsersCheck(
    @Query('hours', new DefaultValuePipe(24), ParseIntPipe) hours: number,
  ) {
    if (hours < 1) {
      throw new BadRequestException('hours must be at least 1');
    }
    if (!(await this.userManager.startOutdatedUsersCheck(hours))) {
      throw new ConflictException('An outdated users check is already running');
    }
    return { status: 'started', hours };
  }

  // #endregion Public Methods (3)
}
