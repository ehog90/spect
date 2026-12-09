import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';

import { DisqusProbeController } from './controllers/disqus-probe/disqus-probe.controller';
import { DisqusFetcherService } from './services/disqus-fetcher/disqus-fetcher.service';

@Module({
  providers: [DisqusFetcherService],
  imports: [HttpModule],
  exports: [DisqusFetcherService],
  controllers: [DisqusProbeController],
})
export class DisqusFetcherModule {}
