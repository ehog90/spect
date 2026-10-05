import {
  DisqusVote,
  LivePostBody,
  LiveTypingBody,
  LiveVoteBody,
} from '@ehog90/spect-entities';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import moment from 'moment';
import { Subject, Subscription } from 'rxjs';

import { minutes, seconds } from '../../../../utils/time';
import { wait } from '../../../../utils/wait';
import { DisqusFetcherService } from '../../../disqus-fetcher/services/disqus-fetcher/disqus-fetcher.service';
import { CommentManagerService } from '../../../message-broker/services/comment-manager/comment-manager.service';
import { DaoService } from '../../../mongo/services/dao/dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { LiveMessage } from '../../entities/live-message';
import { LiveStream } from '../../live-stream';
import { InternetTestService } from '../internet-test/internet-test.service';
import { LiveStreamStore } from '../live-stream.store';

@Injectable()
export class LiveStreamService implements OnModuleDestroy {
  // #region Properties (4)

  private readonly logger = new Logger(LiveStreamService.name);
  private readonly scheduleMs = minutes(1, 'MS');
  private readonly shutdownWaitMs = seconds(10, 'MS');
  private scheduleInterval?: NodeJS.Timeout;
  private syncTask?: Promise<void>;
  private readonly pendingStreams = new Map<
    string,
    Promise<LiveStream | undefined>
  >();
  private messageSubscription?: Subscription;
  private shuttingDown = false;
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
    this.setup().catch((error) =>
      this.logger.error(`❌ Failed to set up live streams: ${error}`),
    );
  }

  public async onModuleDestroy() {
    this.shuttingDown = true;
    clearInterval(this.scheduleInterval);
    await Promise.race([this.syncTask, wait(this.shutdownWaitMs)]);
    this.messageSubscription?.unsubscribe();
    this.messages.complete();
    this.streamStore.cleanStore();
  }

  // #endregion Constructors (1)

  // #region Public Methods (1)

  public async ensureLiveStream(
    threadId: string,
    forumId: string,
    slug?: string,
  ): Promise<LiveStream | undefined> {
    if (this.shuttingDown) return undefined;
    const pending = this.pendingStreams.get(threadId);
    if (pending) return pending;

    const task = (async () => {
      if (this.streamStore.isStreamInStore(threadId)) return undefined;
      const stream = await this.generateThread(threadId, forumId, slug);
      if (!stream) return undefined;
      if (this.shuttingDown) {
        stream.stop();
        return undefined;
      }
      this.streamStore.addStream(stream);
      this.logger.log(
        `🚀 Live stream started on demand for thread ${threadId} (forum: ${forumId})`,
      );
      return stream;
    })();

    this.pendingStreams.set(threadId, task);
    try {
      return await task;
    } finally {
      this.pendingStreams.delete(threadId);
    }
  }

  // #endregion Public Methods (1)

  // #region Private Methods (8)

  private async generateThread(
    threadId: string,
    forumId: string,
    slug?: string,
  ) {
    const liveStream = new LiveStream(this.messages, threadId, forumId, slug);
    try {
      await liveStream.start();
      return liveStream;
    } catch (error) {
      this.logger.warn(
        `⚠️ Failed to start live stream for thread ${threadId} (slug: ${slug ?? 'unknown'}): ${error}`,
      );
      return undefined;
    }
  }

  private async generateThreads(
    threads: { threadId: string; forumId: string; slug?: string }[],
  ) {
    const generated = await Promise.all(
      threads.map((t) => this.generateThread(t.threadId, t.forumId, t.slug)),
    );
    return generated.filter((s): s is LiveStream => !!s);
  }

  private onCommentReceived(
    comment: LivePostBody,
    forumId: string,
    threadId: string,
    slug?: string,
  ) {
    this.logger.log(
      `💬 Comment received: ${comment.id} (${comment.author.name} from ${forumId}, thread: ${threadId}, slug: ${slug ?? 'unknown'})`,
    );
    this.commentManager.addCommentFromLive(comment, forumId);
  }

  private onMessageReceived(l: LiveMessage) {
    if (l.message.message_type === 'Post') {
      this.onCommentReceived(
        l.message.message_body as LivePostBody,
        l.forumId,
        l.threadId,
        l.slug,
      );
    }
    if (l.message.message_type === 'typing') {
      this.onTypingReceived(
        l.message.message_body as LiveTypingBody,
        l.forumId,
      );
    }
    if (l.message.message_type === 'Vote') {
      this.onVoteReceived(l.message.message_body as LiveVoteBody, l.forumId);
    }
  }

  private async onSchedulerTicked() {
    const isInternetWorking =
      await this.internetTester.testInternetConnection();
    if (this.shuttingDown) return;
    this.logger.log(
      `🔄 Syncing new threads, internet connection is ${
        isInternetWorking ? 'alive' : 'not alive'
      }`,
    );
    if (!isInternetWorking) {
      this.streamStore.cleanStore();
    }
    const activeThreadsInCache =
      await this.redisCacheService.getActiveThreads();
    if (this.shuttingDown) return;
    const activeThreadIdsInCache = activeThreadsInCache.map((x) => x.threadId);

    // get new thread data
    const newThreadData = this.streamStore.getNewStreams(activeThreadsInCache);

    // generate and save new threads (shares in-flight creations with on-demand starts)
    const newThreads = (
      await Promise.all(
        newThreadData.map((t) =>
          this.ensureLiveStream(t.threadId, t.forumId, t.slug),
        ),
      )
    ).filter((s): s is LiveStream => !!s);
    if (this.shuttingDown) return;

    // remove timeouted threads
    const outdatedStreams = this.streamStore.removeOutdatedStreams(
      activeThreadIdsInCache,
    );
    const nonWorkingThreads = this.streamStore.removeNonWorkingThreads();

    this.logger.log(
      `✅ Threads successfully synced. New threads: ${newThreads.length}, Non-working: ${nonWorkingThreads.length}, Outdated: ${outdatedStreams.length}`,
    );
  }

  private runSchedulerTick() {
    if (this.shuttingDown || this.syncTask) return this.syncTask;

    this.syncTask = this.onSchedulerTicked().finally(() => {
      this.syncTask = undefined;
    });
    return this.syncTask;
  }

  private onTypingReceived(typing: LiveTypingBody, forumId: string) {
    this.logger.log(`⌨️ Typing received: ${typing.post}`);
    this.commentManager.addTyping(typing, forumId);
  }

  private onVoteReceived(vote: LiveVoteBody, forumId: string) {
    const disqusVote = DisqusVote.fromLivePost(vote, forumId);
    this.commentManager.addVote(disqusVote);
    this.logger.log(
      `${disqusVote.voteTypeEmoji()} Vote received: ${vote.id} (${
        vote.voter?.name
      } from ${forumId})`,
    );
  }

  private async setup() {
    this.messageSubscription = this.messages.subscribe((message) =>
      this.onMessageReceived(message),
    );
    this.logger.log(`📡 Getting threads from Disqus...`);
    const watchedForums = await this.dao.getActiveWatchedForums();
    if (this.shuttingDown) return;
    const latestThreads =
      await this.disqusFetcherService.getLatestThreadsForForums(
        watchedForums.map((x) => x.disqusId),
        moment().subtract(6, 'hours').toDate(),
      );
    if (this.shuttingDown) return;
    this.logger.log(
      `📥 Got ${latestThreads.length} active threads from Disqus`,
    );
    await this.redisCacheService.addThreadsToCache(latestThreads);
    if (this.shuttingDown) return;
    const newThreads = await this.generateThreads(
      latestThreads.map((t) => ({
        forumId: t.forum,
        threadId: t.id,
        slug: t.slug,
      })),
    );
    if (this.shuttingDown) {
      newThreads.forEach((stream) => stream.stop());
      return;
    }
    this.streamStore.addStreams(newThreads);
    this.logger.log(`✅ Threads are initialized.`);
    this.scheduleInterval = setInterval(
      () => this.runSchedulerTick(),
      this.scheduleMs,
    );
  }

  // #endregion Private Methods (8)
}
