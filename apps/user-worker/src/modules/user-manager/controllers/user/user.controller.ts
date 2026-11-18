import { IBulkUserRequest, IUserBasic } from '@ehog90/spect-entities';
import {
  Body,
  Controller,
  Delete,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import { mapCachedUserToRestResponse } from '../../../../utils/mappers';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

@Controller('')
@ApiTags('user')
export class UserController {
  // #region Constructors (1)

  constructor(private readonly cacheService: RedisCacheService) {}

  // #endregion Constructors (1)

  // #region Public Methods (4)

  @Get('search')
  @ApiOperation({ summary: 'Search cached users by name or username' })
  @ApiQuery({
    name: 'keyword',
    required: true,
    type: 'string',
    description: 'Text to match against cached users',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Maximum number of users to return',
  })
  @ApiOkResponse({ description: 'Users matching the keyword, newest first' })
  public async searchUsers(
    @Query('keyword') keyword: string,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<IUserBasic[]> {
    const { userIds } = await this.cacheService.searchForUsers(
      keyword?.toLowerCase() ?? '',
    );
    const users = await this.cacheService.getUsers(userIds.slice(0, limit));
    return users
      .map(([id, user]) => mapCachedUserToRestResponse(id, user))
      .toSorted(
        (a, b) =>
          new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime(),
      );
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
  public async getUsers(
    @Body() request: IBulkUserRequest,
  ): Promise<IUserBasic[]> {
    const users = await this.cacheService.getUsers(request.userIds);
    return users.map(([id, user]) => mapCachedUserToRestResponse(id, user));
  }

  @Get('rebuild/full')
  @ApiOperation({ summary: 'Rebuild the entire user cache from MongoDB' })
  public async rebuildFullCache(): Promise<void> {
    await this.cacheService.rebuildCache();
  }

  @Get('rebuild/last-hours')
  @ApiOperation({
    summary: 'Rebuild cache entries for users updated in the last N hours',
  })
  @ApiQuery({
    name: 'hours',
    required: true,
    type: Number,
    description: 'Number of hours to look back',
  })
  public async rebuildCacheForLastHours(
    @Query('hours', ParseIntPipe) hours: number,
  ): Promise<void> {
    await this.cacheService.rebuildCache(hours);
  }

  @Delete('wipe')
  @ApiOperation({ summary: 'Delete all cached users and keywords' })
  public async wipeUserCache(): Promise<void> {
    await this.cacheService.wipeUserAndKeywordsCache();
  }

  // #endregion Public Methods (4)
}
