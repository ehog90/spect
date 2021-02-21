import { CacheBuilderService } from './../../cache-builder/cache-builder.service';
import { Controller, Get, Query } from '@nestjs/common';

@Controller('cache')
export class CacheController {
  constructor(private cacheService: CacheBuilderService) {}

  @Get()
  public async findAll(@Query('searchFor') searchFor: string) {
    return await this.cacheService.searchForUsers(searchFor);
  }
}
