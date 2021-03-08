import { Injectable, Logger } from '@nestjs/common';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { LiveStreamEntity } from '../../live-stream-entity';
import { difference } from 'lodash';
import { LiveRoot } from 'src/interfaces/live/live-root';
import { LiveVoteBody } from 'src/interfaces/live/live-vote';
import { LiveTypingBody } from 'src/interfaces/live/live-typing';
import { LivePostBody } from 'src/interfaces/live/live-post';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { DisqusFetcherService } from 'src/modules/disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import * as moment from 'moment';

@Injectable()
export class LiveStreamService {
  // #region Properties (4)

  private readonly logger = new Logger(LiveStreamService.name);
  private readonly scheduleMilliseconds = 60_000;

  private activeThreads: LiveStreamEntity[] = [];
  private schedulerTimer: NodeJS.Timer;

  // #endregion Properties (4)

  // #region Constructors (1)

  constructor(
    private redisCacheService: RedisCacheService,
    private dao: DaoService,
    private disqusFetcherService: DisqusFetcherService,
  ) {
    this.setup();
  }

  private async setup() {
    this.logger.log(`Getting threads from Disqus...`);
    const watchedForums = await this.dao.getActiveWatchedForums();
    const latestThreads = await this.disqusFetcherService.getLatestThreadsForForums(
      watchedForums.map((x) => x.disqusId),
      moment().subtract(6, 'hours').toDate(),
    );
    this.logger.log(`Got ${latestThreads.length} active threads from Disqus`);
    const latestThreadIds = latestThreads.map((t) => t.id);
    await this.redisCacheService.addThreadsToCache(latestThreadIds);
    this.activeThreads = this.generateThreads(latestThreadIds);
    this.logger.log(`Threads are initialized.`);
    this.schedulerTimer = setInterval(
      () => this.onSchedulerTicked(),
      this.scheduleMilliseconds,
    );
    this.onSchedulerTicked();
  }

  // #endregion Constructors (1)

  // #region Private Accessors (1)

  private get activeThreadIds() {
    return this.activeThreads.map((t) => t.threadId);
  }

  // #endregion Private Accessors (1)

  // #region Private Methods (5)

  private onCommentReceived(comment: LivePostBody) {
    this.logger.log(`Comment received: ${comment.id} ${comment.author.name}`);
  }

  private onMessageReceived(message: LiveRoot) {
    if (message.message_type === 'Post') {
      this.onCommentReceived(message.message_body as LivePostBody);
    }
    if (message.message_type === 'typing') {
      this.onTypingReceived(message.message_body as LiveTypingBody);
    }
    if (message.message_type === 'Vote') {
      this.onVoteReceived(message.message_body as LiveVoteBody);
    }
  }

  private async onSchedulerTicked() {
    this.logger.log('Syncing new threads');
    const activeThreads = await this.redisCacheService.getActiveThreads();
    // getting inactive threads from current thread ids
    const threadIdsNotActiveAnymore = difference(
      this.activeThreadIds,
      activeThreads,
    );
    // getting new thread ids
    const threadIdsNew = difference(activeThreads, this.activeThreadIds);
    const newThreads = this.generateThreads(threadIdsNew);

    // getting threads to kill
    const threadsToKill = this.activeThreads.filter(
      (x) => threadIdsNotActiveAnymore.indexOf(x.threadId) > -1,
    );
    threadsToKill.forEach((t) => t.stop());

    this.activeThreads = [
      ...this.activeThreads.filter((t) => t.working),
      ...newThreads,
    ];
  }

  private onTypingReceived(typing: LiveTypingBody) {
    this.logger.log(`Typing received: ${typing.post}`);
  }

  private onVoteReceived(vote: LiveVoteBody) {
    this.logger.log(`Vote received: ${vote.id}`);
  }

  private generateThreads(threadIds: string[]) {
    return threadIds.map((id) => this.generateThread(id));
  }

  private generateThread(threadId: string) {
    const liveStream = new LiveStreamEntity(threadId);
    liveStream.start();
    liveStream.messages.subscribe((message) => this.onMessageReceived(message));
    return liveStream;
  }

  // #endregion Private Methods (5)
}
