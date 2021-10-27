import { UserStatus } from '@ehog90/spect-entities/user';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DisqusUser } from 'src/modules/disqus-fetcher/entities/user';
import { UserFetcherService } from 'src/modules/disqus-fetcher/services/user-fetcher/user-fetcher.service';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';

@Controller('user-manager')
@ApiTags('User Management')
export class UserManagerController {
  // #region Constructors (1)

  constructor(
    public readonly userFetcher: UserFetcherService,
    public readonly dao: DaoService,
    public readonly cache: RedisCacheService,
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
    const [status, userInfo] = await this.userFetcher.getUserInfo(userId);
    await this.dao.upsertUser(userId, status, userInfo);
    await this.cache.updateUser(userId);
  }

  // #endregion Public Methods (2)
}
