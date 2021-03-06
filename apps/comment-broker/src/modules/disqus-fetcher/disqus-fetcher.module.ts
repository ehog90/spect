import { HttpModule, Module } from '@nestjs/common';
import { DisqusFetcherService } from './services/disqus-fetcher/disqus-fetcher.service';

@Module({
  providers: [DisqusFetcherService],
  imports: [HttpModule],
  exports: [DisqusFetcherService],
})
export class DisqusFetcherModule {}
