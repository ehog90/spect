import { UserStatus } from '@ehog90/spect-entities';
import {
  Controller,
  Get,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
} from '@nestjs/swagger';

import { DisqusUser } from '../../../disqus-fetcher/entities/user.types';
import { UserFetcherService } from '../../../disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { UserManagerService } from '../../services/user-manager/user-manager.service';

@Controller('user-manager')
@ApiTags('User Management')
export class UserManagerController {
  constructor(
    public readonly userFetcher: UserFetcherService,
    private readonly userManager: UserManagerService,
  ) {}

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
}
