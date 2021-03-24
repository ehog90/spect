import { Controller, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';

@Controller('user-update')
@ApiTags('user-update')
export class UserUpdateController {
  // #region Constructors (1)

  constructor(private cacheService: RedisCacheService) {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  @Put()
  public async triggerFullReload(
    @Query('userId') userId: string,
  ): Promise<string> {
    return this.cacheService.updateUser(userId);
  }

  // #endregion Public Methods (1)
}
