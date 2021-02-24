import { CacheBuilderService } from './../../cache-builder/cache-builder.service';
import { Controller, Get, HttpStatus, Query, Res } from '@nestjs/common';

@Controller('cache')
export class CacheController {
  constructor(private cacheService: CacheBuilderService) {}

  @Get('search')
  public async findAll(@Query('searchFor') searchFor: string) {
    return await this.cacheService.searchForUsers(searchFor);
  }

  @Get('user')
  public async getUser(@Res() res, @Query('userId') userId: string) {
    const user = await this.cacheService.getUser(userId);
    if (!user) {
      res.status(HttpStatus.NOT_FOUND).send();
    } else {
      res.status(HttpStatus.OK).json(user);
    }
  }

  @Get('full-reload')
  public async triggerFullReload() {
    this.cacheService.rebuildCache();
  }

  @Get('partial-reload')
  public async triggerPartialReload(@Query('hours') hours: number) {
    this.cacheService.rebuildCache(hours);
  }
}
