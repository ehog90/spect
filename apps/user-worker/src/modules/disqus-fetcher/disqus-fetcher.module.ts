import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';

import { UserBlockerService } from './services/user-blocker/user-blocker.service';
import { UserFetcherService } from './services/user-fetcher/user-fetcher.service';

@Module({
  providers: [UserFetcherService, UserBlockerService],
  imports: [HttpModule],
  exports: [UserFetcherService, UserBlockerService],
})
export class DisqusFetcherModule {}
