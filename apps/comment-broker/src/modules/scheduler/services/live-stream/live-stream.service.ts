import {
  DisqusVote,
  LivePostBody,
  LiveTypingBody,
  LiveVoteBody,
} from '@ehog90/spect-entities';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import moment from 'moment';
import { debounceTime, Subject, Subscription } from 'rxjs';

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
import { LiveThreadsDistributorService } from '../live-threads/live-threads-distributor.service';

const DEFAULT_MAX_STREAMS = 100;

function parseMaxStreams(value: string | undefined): number {
  const parsed = Number(value);
  return value && Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_MAX_STREAMS;
}

function toTimestamp(value: Date | string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const ms = moment.utc(value).valueOf();
  return Number.isNaN(ms) ? undefined : ms;
}

@Injectable()
export class LiveStreamService implements OnModuleDestroy {
  // #region Properties (4)

  private readonly logger = new Logger(LiveStreamService.name);
  private readonly maxStreams = parseMaxStreams(
    process.env.LIVE_STREAM_MAX_THREADS,
  );
  private readonly scheduleMs = minutes(1, 'MS');
  private readonly shutdownWaitMs = seconds(10, 'MS');
  private readonly liveThreadsDebounceMs = seconds(1, 'MS');
  private scheduleInterval?: NodeJS.Timeout;
  private syncTask?: Promise<void>;
  private readonly pendingStreams = new Map<
    string,
    Promise<LiveStream | undefined>
  >();
  private messageSubscription?: Subscription;
  private liveThreadsSubscription?: Subscription;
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
    private readonly liveThreadsDistributor: LiveThreadsDistributorService,
  ) {
    this.liveThreadsSubscription = this.streamStore.changes
      .pipe(debounceTime(this.liveThreadsDebounceMs))
      .subscribe(() => this.distributeLiveThreads());
    this.setup().catch((error) =>
      this.logger.error(`❌ Failed to set up live streams: ${error}`),
    );
  }

  public async onModuleDestroy() {
    this.shuttingDown = true;
    clearInterval(this.scheduleInterval);
    await Promise.race([this.syncTask, wait(this.shutdownWaitMs)]);
    this.messageSubscription?.unsubscribe();
    this.liveThreadsSubscription?.unsubscribe();
    this.messages.complete();
    this.streamStore.cleanStore();
    // Best effort: tell consumers nothing is streamed anymore.
    await Promise.race([
      this.liveThreadsDistributor.distribute([]),
      wait(this.shutdownWaitMs),
    ]);
  }

  // #endregion Constructors (1)

  // #region Public Methods (1)

  public async ensureLiveStream(
    threadId: string,
    forumId: string,
    slug?: string,
    createdAt?: Date | string,
  ): Promise<LiveStream | undefined> {
    if (this.shuttingDown) return undefined;
    const pending = this.pendingStreams.get(threadId);
    if (pending) return pending;
    if (this.streamStore.isStreamInStore(threadId)) return undefined;
    const created = toTimestamp(createdAt);
    if (!this.hasFreeStreamSlot() && !this.evictOldestStreamFor(created)) {
      this.logger.warn(
        `⏸️ Stream limit of ${this.maxStreams} reached, not streaming thread ${threadId} (forum: ${forumId})`,
      );
      return undefined;
    }

    const task = (async () => {
      const stream = await this.generateThread(
        threadId,
        forumId,
        slug,
        created,
      );
      if (!stream) return undefined;
      if (this.shuttingDown) {
        stream.stop();
        return undefined;
      }
      this.streamStore.addStream(stream);
      this.logger.log(
        `🚀 Live stream started for thread ${threadId} (forum: ${forumId})`,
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

  private occupiedStreamSlots(): number {
    return this.streamStore.size + this.pendingStreams.size;
  }

  private distributeLiveThreads() {
    if (this.shuttingDown) return Promise.resolve();
    return this.liveThreadsDistributor.distribute(this.streamStore.liveThreads);
  }

  private hasFreeStreamSlot(): boolean {
    return this.occupiedStreamSlots() < this.maxStreams;
  }

  // Frees a slot by stopping the oldest known stream, but only if the incoming thread is newer.
  private evictOldestStreamFor(created: number | undefined): boolean {
    if (created === undefined) return false;
    const known = this.streamStore
      .getStreams()
      .filter(
        (stream): stream is LiveStream & { createdAt: number } =>
          stream.createdAt !== undefined,
      );
    if (known.length === 0) return false;
    const oldest = known.reduce((a, b) => (b.createdAt < a.createdAt ? b : a));
    if (created <= oldest.createdAt) return false;
    this.logger.log(
      `♻️ Stopping stream for thread ${oldest.threadId} to make room for a newer thread`,
    );
    this.streamStore.removeStream(oldest.threadId);
    return true;
  }

  private async generateThread(
    threadId: string,
    forumId: string,
    slug?: string,
    createdAt?: number,
  ) {
    const liveStream = new LiveStream(
      this.messages,
      threadId,
      forumId,
      slug,
      createdAt,
    );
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

    // get new thread data, only as many as the stream limit allows
    const newThreadData = this.streamStore
      .getNewStreams(activeThreadsInCache)
      .slice(0, Math.max(0, this.maxStreams - this.occupiedStreamSlots()));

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
    // Also refreshes the Redis TTL when nothing changed.
    await this.distributeLiveThreads();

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
    const mostRecentThreads = [...latestThreads]
      .sort((a, b) => moment.utc(b.createdAt).diff(moment.utc(a.createdAt)))
      .slice(0, this.maxStreams);
    await Promise.all(
      mostRecentThreads.map((t) =>
        this.ensureLiveStream(t.id, t.forum, t.slug, t.createdAt),
      ),
    );
    if (this.shuttingDown) return;
    await this.distributeLiveThreads();
    this.logger.log(`✅ Threads are initialized.`);
    this.scheduleInterval = setInterval(
      () => this.runSchedulerTick(),
      this.scheduleMs,
    );
  }

  // #endregion Private Methods (8)
}
