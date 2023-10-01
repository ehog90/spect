import { Module } from '@nestjs/common';

import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { ThreadEnricherService } from './services/thread-enricher/thread-enricher.service';

@Module({
  imports: [RedisCacheModule, DisqusFetcherModule],
  providers: [ThreadEnricherService],
  exports: [ThreadEnricherService],
})
export class EnricherModule {}
