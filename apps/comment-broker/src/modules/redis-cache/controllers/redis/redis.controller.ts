import { Controller, Delete, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { RedisCacheService } from '../../services/redis-cache/redis-cache.service';

@Controller('redis')
@ApiTags('Redis')
export class RedisController {
  // #region Constructors (1)

  constructor(private readonly redisCacheService: RedisCacheService) {}

  // #endregion Constructors (1)

  // #region Public Methods (3)

  @Delete('cached-comments')
  public async deleteCachedComments(): Promise<string[]> {
    return await this.redisCacheService.deleteCachedCommentKeys();
  }

  @Get('cached-comments')
  public async getCachedComments(): Promise<string[]> {
    return await this.redisCacheService.getCachedCommentKeys();
  }

  // #endregion Public Methods (3)
}
