import { Controller, Put, Query } from '@nestjs/common';
import { CacheBuilderService } from 'src/modules/redis-cache/services/cache-builder/cache-builder.service';

@Controller('user-update')
export class UserUpdateController {
  // #region Constructors (1)

  constructor(private cacheService: CacheBuilderService) {}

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
