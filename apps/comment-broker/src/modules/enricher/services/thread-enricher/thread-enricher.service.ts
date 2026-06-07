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
      this.logger.debug(
        `Enriching comment with thread info [threadId=${threadId}]`,
      );
      const isThreadInfoInCache =
        await this.redisCacheService.isThreadInfoInCache(threadId);
      if (isThreadInfoInCache) {
        this.logger.debug(`Thread info cache HIT [threadId=${threadId}]`);
        const disqusThread =
          await this.redisCacheService.getThreadInfoFromCache(threadId);
        this.logger.debug(
          `Thread info retrieved from cache [threadId=${threadId}]`,
        );
        comment.threadBody = ThreadBody.fromRestThread(disqusThread);
      } else {
        this.logger.debug(
          `Thread info cache MISS [threadId=${threadId}] — fetching from Disqus`,
        );
        const disqusThread =
          await this.disqusFetcherService.getThreadInfo(threadId);
        this.logger.debug(
          `Thread info fetched from Disqus [threadId=${threadId}, link=${disqusThread.link}]`,
        );
        const threadDescription =
          await this.disqusFetcherService.extractThreadDescription(
            threadId,
            disqusThread.link,
          );
        this.logger.debug(
          `Thread description extracted [threadId=${threadId}]`,
        );
        disqusThread.message = threadDescription;
        await this.redisCacheService.addThreadInfoToCache(
          threadId,
          disqusThread,
        );
        this.logger.debug(
          `Thread info persisted to cache [threadId=${threadId}]`,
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
