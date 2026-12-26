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
import { ThreadDataService } from '../../../mongo/services/thread-data.service';
import { WatchedForumDataService } from '../../../mongo/services/watched-forum-data.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { LiveMessage } from '../../entities/live-message';
import { LiveStream } from '../../live-stream';
import {
  compareRank,
  outranks,
  rankThread,
  ThreadRank,
  ThreadStats,
} from '../../thread-activity';
import { InternetTestService } from '../internet-test/internet-test.service';
import { LiveStreamStore } from '../live-stream.store';
import { LiveThreadsDistributorService } from '../live-threads/live-threads-distributor.service';

const DEFAULT_MAX_STREAMS = 100;
// At most this many running streams are replaced by more active threads per scheduler tick.
const MAX_SWAPS_PER_TICK = 3;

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
  // Latest activity buckets of the candidate and streamed threads, refreshed on every tick.
  private threadStats = new Map<string, ThreadStats>();
  public messages = new Subject<LiveMessage>();
  public streamStore = new LiveStreamStore();

  // #endregion Properties (4)

  // #region Constructors (1)

  constructor(
    private readonly redisCacheService: RedisCacheService,
    private readonly threadData: ThreadDataService,
    private readonly watchedForumData: WatchedForumDataService,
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
    // Best effort: close the time windows and tell consumers nothing is streamed anymore.
    await Promise.race([
      Promise.all([
        this.recordStreamingTimeWindows(),
        this.liveThreadsDistributor.distribute([]),
      ]),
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
    if (
      !this.hasFreeStreamSlot() &&
      !this.evictWeakestStreamFor(threadId, created)
    ) {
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

  // Saves the windows of the running streams and of the ones removed since the previous call.
  private async recordStreamingTimeWindows() {
    const now = new Date();
    const windows = [
      ...this.streamStore.takeRemovedStreams(),
      ...this.streamStore.getStreams(),
    ].flatMap(({ threadId, connectedAt, disconnectedAt }) =>
      connectedAt
        ? [{ threadId, from: connectedAt, to: disconnectedAt ?? now }]
        : [],
    );
    try {
      await this.threadData.saveStreamingTimeWindows(windows);
    } catch (error) {
      this.logger.warn(`⚠️ Failed to save streaming time windows: ${error}`);
    }
  }

  private hasFreeStreamSlot(): boolean {
    return this.occupiedStreamSlots() < this.maxStreams;
  }

  private rankOf(
    threadId: string,
    createdAt: number | undefined,
    now = Date.now(),
  ): ThreadRank {
    return rankThread(this.threadStats.get(threadId), createdAt, now);
  }

  private findWeakestStream(
    now: number,
  ): { stream: LiveStream; rank: ThreadRank } | undefined {
    let weakest: { stream: LiveStream; rank: ThreadRank } | undefined;
    for (const stream of this.streamStore.getStreams()) {
      const rank = this.rankOf(stream.threadId, stream.createdAt, now);
      if (!weakest || compareRank(rank, weakest.rank) > 0) {
        weakest = { stream, rank };
      }
    }
    return weakest;
  }

  // Whether starting this thread would stop a less active running stream.
  private canReplaceWeakestStream(thread: ThreadRank, now: number): boolean {
    const weakest = this.findWeakestStream(now);
    return !!weakest && outranks(thread, weakest.rank);
  }

  // Frees a slot by stopping the least active stream, but only if the incoming thread clearly outranks it.
  private evictWeakestStreamFor(
    threadId: string,
    created: number | undefined,
  ): boolean {
    const now = Date.now();
    const weakest = this.findWeakestStream(now);
    if (
      !weakest ||
      !outranks(this.rankOf(threadId, created, now), weakest.rank)
    )
      return false;
    this.logger.log(
      `♻️ Stopping stream for thread ${weakest.stream.threadId} (score ${weakest.rank.score.toFixed(2)}) to make room for a more active thread`,
    );
    this.streamStore.removeStream(weakest.stream.threadId);
    return true;
  }

  // Fresh activity buckets for ranking; on failure the previous stats (or recency alone) are used.
  private async refreshThreadStats(threadIds: string[]) {
    try {
      this.threadStats = await this.threadData.getThreadStats(threadIds);
    } catch (error) {
      this.logger.warn(`⚠️ Failed to load thread activity stats: ${error}`);
    }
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

    // rank threads by recent activity, then fill free slots and swap in clearly more active ones
    await this.refreshThreadStats([
      ...new Set([
        ...activeThreadIdsInCache,
        ...this.streamStore.getStreams().map((s) => s.threadId),
      ]),
    ]);
    if (this.shuttingDown) return;
    const now = Date.now();
    const freeSlots = Math.max(0, this.maxStreams - this.occupiedStreamSlots());
    const newThreadData = this.streamStore
      .getNewStreams(activeThreadsInCache)
      .map((thread) => ({
        thread,
        rank: this.rankOf(thread.threadId, toTimestamp(thread.created), now),
      }))
      .sort((a, b) => compareRank(a.rank, b.rank))
      .filter(
        (candidate, index) =>
          index < freeSlots ||
          this.canReplaceWeakestStream(candidate.rank, now),
      )
      .slice(0, freeSlots + MAX_SWAPS_PER_TICK)
      .map((candidate) => candidate.thread);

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
    await this.recordStreamingTimeWindows();
    // Retries the Kafka notification if an earlier publish failed.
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
    const watchedForums = await this.watchedForumData.getActiveWatchedForums();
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
    await this.refreshThreadStats(latestThreads.map((t) => t.id));
    if (this.shuttingDown) return;
    const now = Date.now();
    const mostActiveThreads = latestThreads
      .map((thread) => ({
        thread,
        rank: this.rankOf(thread.id, toTimestamp(thread.createdAt), now),
      }))
      .sort((a, b) => compareRank(a.rank, b.rank))
      .slice(0, this.maxStreams)
      .map((candidate) => candidate.thread);
    await Promise.all(
      mostActiveThreads.map((t) =>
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
