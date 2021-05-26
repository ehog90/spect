import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DisqusUser } from 'src/modules/disqus-fetcher/entities/user';
import { UserFetcherService } from 'src/modules/disqus-fetcher/services/user-fetcher/user-fetcher.service';

@Controller('user-manager')
@ApiTags('User Management')
export class UserManagerController {
  constructor(public readonly userFetcher: UserFetcherService) {}

  @Get('get-disqus-status')
  public async getUserStatusFromDisqus(
    @Query('userId') userId: string,
  ): Promise<[UserStatus, DisqusUser]> {
    return await this.userFetcher.getUserInfo(userId);
  }
}
