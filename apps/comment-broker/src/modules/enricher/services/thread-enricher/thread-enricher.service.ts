import { DisqusComment, ThreadBody } from '@ehog90/spect-entities';
import { Injectable, Logger } from '@nestjs/common';
import { threadId } from 'worker_threads';

import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

@Injectable()
export class ThreadEnricherService {
  private logger = new Logger(ThreadEnricherService.name);

  constructor(
    private readonly disqusFetcherService: DisqusFetcherService,
    private readonly redisCacheService: RedisCacheService,
  ) {}

  public async enrichCommentWithThreadInfo(comment: DisqusComment) {
    try {
      const threadId = comment?.threadBody?.threadId;
      const isThreadInfoInCache =
        await this.redisCacheService.isThreadInfoInCache(threadId);
      if (isThreadInfoInCache) {
        const disqusThread =
          await this.redisCacheService.getThreadInfoFromCache(threadId);
        comment.threadBody = ThreadBody.fromRestThread(disqusThread);
      } else {
        const disqusThread =
          await this.disqusFetcherService.getThreadInfo(threadId);
        const threadDescription =
          await this.disqusFetcherService.extractThreadDescription(
            threadId,
            disqusThread.link,
          );
        disqusThread.message = threadDescription;
        await this.redisCacheService.addThreadInfoToCache(
          threadId,
          disqusThread,
        );
        const threadBody = ThreadBody.fromRestThread(disqusThread);
        comment.threadBody = threadBody;
        this.logger.log(`Tread data got from Disqus: ${threadId}`);
      }
    } catch (err) {
      this.logger.error(`Failed to enrich thread: ${threadId}`);
    }
  }
}
