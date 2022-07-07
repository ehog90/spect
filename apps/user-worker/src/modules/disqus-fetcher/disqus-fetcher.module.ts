import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';

import { UserFetcherService } from './services/user-fetcher/user-fetcher.service';

@Module({
  providers: [UserFetcherService],
  imports: [HttpModule],
  exports: [UserFetcherService],
})
export class DisqusFetcherModule {}
