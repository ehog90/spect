import { Module } from '@nestjs/common';
import { DisqusFetcherService } from './services/disqus-fetcher/disqus-fetcher.service';
import { DisqusProbeController } from './controllers/disqus-probe/disqus-probe.controller';
import { HttpModule } from '@nestjs/axios';

@Module({
  providers: [DisqusFetcherService],
  imports: [HttpModule],
  exports: [DisqusFetcherService],
  controllers: [DisqusProbeController],
})
export class DisqusFetcherModule {}
