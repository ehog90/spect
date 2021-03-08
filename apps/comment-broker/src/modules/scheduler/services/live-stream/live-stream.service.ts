import { Injectable, Logger } from '@nestjs/common';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { LiveStreamEntity } from '../../live-stream-entity';
import { differenceBy } from 'lodash';
import { LiveVoteBody } from 'src/interfaces/live/live-vote';
import { LiveTypingBody } from 'src/interfaces/live/live-typing';
import { LivePostBody } from 'src/interfaces/live/live-post';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { DisqusFetcherService } from 'src/modules/disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import * as moment from 'moment';
import { CommentManagerService } from 'src/modules/message-broker/comment-manager/comment-manager.service';
import { LiveMessage } from '../../entities/live-message';
import { DisqusVote } from 'src/interfaces/shared/vote';

@Injectable()
export class LiveStreamService {
  // #region Properties (4)

  private readonly logger = new Logger(LiveStreamService.name);
  private readonly scheduleMilliseconds = 60_000;

  private schedulerTimer: NodeJS.Timer;

  public activeThreads: LiveStreamEntity[] = [];

  // #endregion Properties (4)

  // #region Constructors (1)

  constructor(
    private redisCacheService: RedisCacheService,
    private dao: DaoService,
    private disqusFetcherService: DisqusFetcherService,
    private commentManager: CommentManagerService,
  ) {
    this.setup();
  }

  // #endregion Constructors (1)

  // #region Private Accessors (1)

  private get activeThreadIds() {
    return this.activeThreads.map((t) => t.threadId);
  }

  // #endregion Private Accessors (1)

  // #region Private Methods (8)

  private generateThread(threadId: string, forumId: string) {
    const liveStream = new LiveStreamEntity(threadId, forumId);
    liveStream.start();
    liveStream.messages.subscribe((message) => this.onMessageReceived(message));
    return liveStream;
  }

  private generateThreads(threads: { threadId: string; forumId: string }[]) {
    return threads.map((t) => this.generateThread(t.threadId, t.forumId));
  }

  private onCommentReceived(comment: LivePostBody, forumId: string) {
    this.logger.log(`Comment received: ${comment.id} ${comment.author.name}`);
    this.commentManager.addCommentFromLive(comment, forumId);
  }

  private onMessageReceived(l: LiveMessage) {
    if (l.message.message_type === 'Post') {
      this.onCommentReceived(l.message.message_body as LivePostBody, l.forumId);
    }
    if (l.message.message_type === 'typing') {
      this.onTypingReceived(l.message.message_body as LiveTypingBody);
    }
    if (l.message.message_type === 'Vote') {
      this.onVoteReceived(l.message.message_body as LiveVoteBody, l.forumId);
    }
  }

  private async onSchedulerTicked() {
    this.logger.log('Syncing new threads');
    const activeThreadsInCache = await this.redisCacheService.getActiveThreads();
    // getting inactive threads from current thread ids
    const threadIdsNotActiveAnymore = differenceBy(
      this.activeThreads,
      activeThreadsInCache,
      (t) => t.threadId,
    );
    // getting new thread ids
    const threadIdsNew = differenceBy(activeThreadsInCache, this.activeThreads);
    const newThreads = this.generateThreads(threadIdsNew);

    // getting threads to kill
    const threadsToKill = this.activeThreads.filter(
      (t) => !threadIdsNotActiveAnymore.find((a) => a.threadId == t.threadId),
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

  private onVoteReceived(vote: LiveVoteBody, forumId: string) {
    this.logger.log(`Vote received: ${vote.id}`);
    const disqusVote = DisqusVote.fromLivePost(vote, forumId);
    this.commentManager.addVote(disqusVote);
  }

  private async setup() {
    this.logger.log(`Getting threads from Disqus...`);
    const watchedForums = await this.dao.getActiveWatchedForums();
    const latestThreads = await this.disqusFetcherService.getLatestThreadsForForums(
      watchedForums.map((x) => x.disqusId),
      moment().subtract(6, 'hours').toDate(),
    );
    this.logger.log(`Got ${latestThreads.length} active threads from Disqus`);
    await this.redisCacheService.addThreadsToCache(latestThreads);
    this.activeThreads = this.generateThreads(
      latestThreads.map((t) => ({ forumId: t.forum, threadId: t.id })),
    );
    this.logger.log(`Threads are initialized.`);
    this.schedulerTimer = setInterval(
      () => this.onSchedulerTicked(),
      this.scheduleMilliseconds,
    );
    this.onSchedulerTicked();
  }

  // #endregion Private Methods (8)
}
