import { Controller, Delete, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { RedisCacheService } from '../../services/redis-cache/redis-cache.service';

@Controller('redis')
@ApiTags('Redis')
export class RedisController {
  constructor(private readonly redisCacheService: RedisCacheService) {}

  @Delete('cached-comments')
  @ApiOperation({ summary: 'Delete all cached comment keys from Redis' })
  @ApiOkResponse({ type: [String], description: 'Deleted comment cache keys' })
  public async deleteCachedComments(): Promise<string[]> {
    return await this.redisCacheService.deleteCachedCommentKeys();
  }

  @Get('cached-comments')
  @ApiOperation({ summary: 'List all comment keys currently cached in Redis' })
  @ApiOkResponse({ type: [String], description: 'Comment cache keys' })
  public async getCachedComments(): Promise<string[]> {
    return await this.redisCacheService.getCachedCommentKeys();
  }
}
