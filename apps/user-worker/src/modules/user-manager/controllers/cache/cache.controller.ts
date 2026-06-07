import { IBulkUserRequest, IBulkUserResponse } from '@ehog90/spect-entities';
import {
  Body,
  Controller,
  Delete,
  Get,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';

import { mapCachedUserToRestResponse } from '../../../../utils/mappers';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

@Controller('cache')
@ApiTags('cache')
export class CacheController {
  // #region Constructors (1)

  constructor(private readonly cacheService: RedisCacheService) {}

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

  @Get('rebuild/full')
  public async triggerFullReload() {
    await this.cacheService.rebuildCache();
  }

  @Get('rebuild/last-hours')
  public async triggerPartialReload(
    @Query('hours', ParseIntPipe) hours: number,
  ) {
    await this.cacheService.rebuildCache(hours);
  }

  @Delete('wipe')
  public async wipeUserCache() {
    await this.cacheService.wipeUserAndKeywordsCache();
  }

  // #endregion Public Methods (4)
}
