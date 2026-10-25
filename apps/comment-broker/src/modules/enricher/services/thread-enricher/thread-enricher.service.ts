import {
  DisqusComment,
  DisqusThread,
  ThreadBody,
} from '@ehog90/spect-entities';
import { Injectable, Logger } from '@nestjs/common';

import { forEachWithConcurrency } from '../../../../utils/array';
import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

const THREAD_INFO_CONCURRENCY = 5;

@Injectable()
export class ThreadEnricherService {
  private logger = new Logger(ThreadEnricherService.name);

  constructor(
    private readonly disqusFetcherService: DisqusFetcherService,
    private readonly redisCacheService: RedisCacheService,
  ) {}

  public async enrichCommentWithThreadInfo(comment: DisqusComment) {
    const threadId = comment?.threadBody?.threadId;
    try {
      const disqusThread = await this.getThreadInfo(threadId);
      comment.threadBody = ThreadBody.fromRestThread(disqusThread);
    } catch (err) {
      this.logger.error(`❌ Failed to enrich thread: ${threadId}`);
    }
  }

  public async warmThreadInfo(threadIds: string[]) {
    const uniqueThreadIds = [...new Set(threadIds.filter(Boolean))];
    await forEachWithConcurrency(
      uniqueThreadIds,
      THREAD_INFO_CONCURRENCY,
      async (threadId) => {
        try {
          await this.getThreadInfo(threadId);
        } catch (err) {
          this.logger.error(`❌ Failed to warm thread info: ${threadId}`);
        }
      },
    );
  }

  private async getThreadInfo(threadId: string): Promise<DisqusThread> {
    this.logger.debug(
      `Enriching comment with thread info [threadId=${threadId}]`,
    );
    const isThreadInfoInCache =
      await this.redisCacheService.isThreadInfoInCache(threadId);
    if (isThreadInfoInCache) {
      this.logger.debug(`Thread info cache HIT [threadId=${threadId}]`);
      return await this.redisCacheService.getThreadInfoFromCache(threadId);
    }
    this.logger.debug(
      `Thread info cache MISS [threadId=${threadId}] — fetching from Disqus`,
    );
    const disqusThread =
      await this.disqusFetcherService.getThreadInfo(threadId);
    const threadDescription =
      await this.disqusFetcherService.extractThreadDescription(
        threadId,
        disqusThread.link,
      );
    disqusThread.message = threadDescription;
    await this.redisCacheService.addThreadInfoToCache(threadId, disqusThread);
    this.logger.log(`🧵 Thread data got from Disqus: ${threadId}`);
    return disqusThread;
  }
}
