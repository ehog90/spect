import { Controller, Put, Query } from '@nestjs/common';
import { IUserIdAndNames } from 'src/entities';
import { CacheBuilderService } from 'src/modules/redis-cache/services/cache-builder/cache-builder.service';

@Controller('user-update')
export class UserUpdateController {
  constructor(private cacheService: CacheBuilderService) {}

  @Put()
  public async triggerFullReload(
    @Query('userId') userId: string,
  ): Promise<IUserIdAndNames> {
    return this.cacheService.updateUser(userId);
  }
}
