import { CacheBuilderService } from './../../cache-builder/cache-builder.service';
import { Controller, Get, Query } from '@nestjs/common';

@Controller('cache')
export class CacheController {
  constructor(private cacheService: CacheBuilderService) {}

  @Get('search')
  public async findAll(@Query('searchFor') searchFor: string) {
    return await this.cacheService.searchForUsers(searchFor);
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
