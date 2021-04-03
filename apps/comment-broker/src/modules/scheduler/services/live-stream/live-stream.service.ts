import { Injectable, Logger } from '@nestjs/common';
import { RedisCacheService } from 'src/modules/redis-cache/services/redis-cache/redis-cache.service';
import { LiveStream } from '../../live-stream';
import { LiveVoteBody } from 'src/interfaces/live/live-vote';
import { LiveTypingBody } from 'src/interfaces/live/live-typing';
import { LivePostBody } from 'src/interfaces/live/live-post';
import { DaoService } from 'src/modules/mongo/services/dao/dao.service';
import { DisqusFetcherService } from 'src/modules/disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import * as moment from 'moment';
import { CommentManagerService } from 'src/modules/message-broker/comment-manager/comment-manager.service';
import { LiveMessage } from '../../entities/live-message';
import { DisqusVote } from 'src/interfaces/shared/vote';
import { Subject } from 'rxjs';
import { minutes, seconds } from 'src/utils/time';
import { LiveStreamStore } from '../../live-stream-store';

@Injectable()
export class LiveStreamService {
  // #region Properties (4)

  private readonly logger = new Logger(LiveStreamService.name);
  private readonly scheduleMs = minutes(1, 'MS');
  public messages = new Subject<LiveMessage>();

  public liveStreamStore = new LiveStreamStore();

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

  // #region Private Methods (8)

  private generateThread(threadId: string, forumId: string) {
    const liveStream = new LiveStream(this.messages, threadId, forumId);
    liveStream.start();
    return liveStream;
  }

  private generateThreads(threads: { threadId: string; forumId: string }[]) {
    return threads.map((t) => this.generateThread(t.threadId, t.forumId));
  }

  private onCommentReceived(comment: LivePostBody, forumId: string) {
    this.logger.log(
      `💬 Comment received: ${comment.id} (${comment.author.name} from ${forumId})`,
    );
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
    const activeThreadsIdsInCache = activeThreadsInCache.map((x) => x.threadId);
    // getting inactive threads from current thread ids
    /*const threadsNotActiveAnymore = this.activeThreads.filter(
      (a) => !activeThreadsInCache.find((x) => x.threadId === a.threadId),
    );*/

    const threadsNotActiveAnymore = this.liveStreamStore.getTimeoutedStreamIds(
      activeThreadsIdsInCache,
    );

    // getting new thread ids

    const newThreadsFromCache = this.liveStreamStore.getNewStreamIds(
      activeThreadsIdsInCache,
    );

    /*const newThreadsFromCache = activeThreadsInCache.filter(
      (a) => !this.activeThreads.find((x) => x.threadId === a.threadId),
    );*/

    const newThreadsWithForum = newThreadsFromCache.map((x) =>
      activeThreadsInCache.find((y) => (y.threadId = x)),
    );

    const newThreads = this.generateThreads(newThreadsWithForum);

    // getting threads to kill
    this.liveStreamStore.killNonWorkingStreams();
    this.liveStreamStore.killStreams(threadsNotActiveAnymore);
    this.liveStreamStore.addStreams(newThreads);
  }

  private onTypingReceived(typing: LiveTypingBody) {
    this.logger.log(`⌨️ Typing received: ${typing.post}`);
  }

  private onVoteReceived(vote: LiveVoteBody, forumId: string) {
    const disqusVote = DisqusVote.fromLivePost(vote, forumId);
    this.commentManager.addVote(disqusVote);
    this.logger.log(
      `${disqusVote.voteTypeEmoji()} Vote received: ${vote.id} (${
        vote.voter.name
      } from ${forumId})`,
    );
  }

  private async setup() {
    this.messages.subscribe((message) => this.onMessageReceived(message));
    this.logger.log(`Getting threads from Disqus...`);
    const watchedForums = await this.dao.getActiveWatchedForums();
    const latestThreads = await this.disqusFetcherService.getLatestThreadsForForums(
      watchedForums.map((x) => x.disqusId),
      moment().subtract(6, 'hours').toDate(),
    );
    this.logger.log(`Got ${latestThreads.length} active threads from Disqus`);
    await this.redisCacheService.addThreadsToCache(latestThreads);
    const newThreads = this.generateThreads(
      latestThreads.map((t) => ({ forumId: t.forum, threadId: t.id })),
    );
    this.liveStreamStore.addStreams(newThreads);
    this.logger.log(`Threads are initialized.`);
    setInterval(() => this.onSchedulerTicked(), this.scheduleMs);
    this.onSchedulerTicked();
  }

  // #endregion Private Methods (8)
}
