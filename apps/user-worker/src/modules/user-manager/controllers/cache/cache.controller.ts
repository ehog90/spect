import { IBulkUserRequest, IBulkUserResponse } from '@ehog90/spect-entities';
import { Body, Controller, Delete, Get, Post, Query } from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { mapCachedUserToRestResponse } from 'src/utils/mappers';

@Controller('cache')
@ApiTags('cache')
export class CacheController {
  // #region Constructors (1)

  constructor(private cacheService: RedisCacheService) {}

  // #endregion Constructors (1)

  // #region Public Methods (4)

  @Get('search')
  public async findAll(@Query('searchFor') searchFor: string) {
    return await this.cacheService.searchForUsers(searchFor);
  }

  @Post('user')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        userIds: {
          type: 'array',
          items: {
            type: 'string',
          },
        },
      },
    },
  })
  public async getUser(
    @Body() request: IBulkUserRequest,
  ): Promise<IBulkUserResponse> {
    const users = await Promise.all(
      request.userIds.map(async (id) => this.cacheService.getUser(id)),
    );
    return {
      users: users
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        .filter(([_, user]) => user != null)
        .map(([id, user]) => mapCachedUserToRestResponse(id, user)),
    };
  }

  @Get('full-reload')
  public async triggerFullReload() {
    this.cacheService.rebuildCache();
  }

  @Get('partial-reload')
  public async triggerPartialReload(@Query('hours') hours: number) {
    this.cacheService.rebuildCache(hours);
  }

  @Delete('clean-User-cache')
  public async clearUserCache() {
    await this.cacheService.cleanUsersFromCache();
  }

  // #endregion Public Methods (4)
}
