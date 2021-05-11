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
import { minutes } from 'src/utils/time';
import { LiveStreamStore } from '../live-stream.store';
import { InternetTestService } from '../internet-test/internet-test.service';

@Injectable()
export class LiveStreamService {
  // #region Properties (4)

  private readonly logger = new Logger(LiveStreamService.name);
  private readonly scheduleMs = minutes(1, 'MS');
  public messages = new Subject<LiveMessage>();
  public streamStore = new LiveStreamStore();

  // #endregion Properties (4)

  // #region Constructors (1)

  constructor(
    private readonly redisCacheService: RedisCacheService,
    private readonly dao: DaoService,
    private readonly disqusFetcherService: DisqusFetcherService,
    private readonly commentManager: CommentManagerService,
    private readonly internetTester: InternetTestService,
  ) {
    this.setup();
  }

  // #endregion Constructors (1)

  // #region Private Methods (8)

  private async generateThread(threadId: string, forumId: string) {
    const liveStream = new LiveStream(this.messages, threadId, forumId);
    await liveStream.start();
    return liveStream;
  }

  private async generateThreads(
    threads: { threadId: string; forumId: string }[],
  ) {
    return await Promise.all(
      threads.map((t) => this.generateThread(t.threadId, t.forumId)),
    );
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
    const isInternetWorking = await this.internetTester.testInternetConnection();
    this.logger.log(
      `Syncing new threads, internet connection is ${
        isInternetWorking ? 'alive' : 'not alive'
      }`,
    );
    if (!isInternetWorking) {
      this.streamStore.cleanStore();
    }
    const activeThreadsInCache = await this.redisCacheService.getActiveThreads();
    const activeThreadIdsInCache = activeThreadsInCache.map((x) => x.threadId);

    // get new thread data
    const newThreadData = this.streamStore.getNewStreams(activeThreadsInCache);

    //generate new threads
    const newThreads = await this.generateThreads(newThreadData);

    //save new threads
    this.streamStore.addStreams(newThreads);

    // remove timeouted threads
    const outdatedStreams = this.streamStore.removeOutdatedStreams(
      activeThreadIdsInCache,
    );
    const nonWorkingThreads = this.streamStore.removeNonWorkingThreads();

    this.logger.log(
      `Threads successfully synced. New threads: ${newThreads.length}, Non-working: ${nonWorkingThreads.length}, Outdated: ${outdatedStreams.length}`,
    );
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
    const newThreads = await this.generateThreads(
      latestThreads.map((t) => ({ forumId: t.forum, threadId: t.id })),
    );
    this.streamStore.addStreams(newThreads);
    this.logger.log(`Threads are initialized.`);
    setInterval(() => this.onSchedulerTicked(), this.scheduleMs);
    this.onSchedulerTicked();
  }

  // #endregion Private Methods (8)
}
