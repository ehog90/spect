import { DisqusComment } from '@ehog90/spect-entities';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { minutes, seconds } from '../../../../utils/time';
import {
  KafkaProducerService,
  RecentActiveForum,
  RecentActiveUser,
} from '../../../kafka/services/kafka-producer/kafka-producer.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';

const DEFAULT_WINDOW_MINUTES = 15;
const parsedWindowMinutes = Number(process.env.RECENT_ACTIVE_USERS_MINUTES);
const WINDOW_MINUTES =
  Number.isFinite(parsedWindowMinutes) && parsedWindowMinutes > 0
    ? parsedWindowMinutes
    : DEFAULT_WINDOW_MINUTES;
const PUBLISH_DEBOUNCE_MS = seconds(1, 'MS');
// Re-checks the dataset so users aging out of the window are also distributed.
const SWEEP_INTERVAL_MS = minutes(1, 'MS');

@Injectable()
export class RecentActiveUsersService implements OnModuleDestroy {
  private readonly logger = new Logger(RecentActiveUsersService.name);
  private readonly windowMs = minutes(WINDOW_MINUTES, 'MS');
  // Serializes Kafka publishes so snapshots reach the topic in order.
  private queue: Promise<void> = Promise.resolve();
  // Serialized forums of the last published snapshot. Undefined after a restart,
  // so the first sweep always publishes the current dataset.
  private lastPublished?: string;
  private flushTimer?: NodeJS.Timeout;

  constructor(
    private readonly redisCacheService: RedisCacheService,
    private readonly kafkaProducerService: KafkaProducerService,
  ) {}

  public async onModuleDestroy() {
    clearTimeout(this.flushTimer);
    await this.queue;
  }

  public async recordComment(comment: DisqusComment): Promise<void> {
    const userId = comment.commentBody?.author?.userId;
    const forumId = comment.forumId;
    if (!userId || !forumId) return;

    const activeAtMs = new Date(comment.commentBody.time).getTime();
    if (
      !Number.isFinite(activeAtMs) ||
      activeAtMs < Date.now() - this.windowMs
    ) {
      return;
    }

    try {
      await this.redisCacheService.addActiveUser(forumId, userId, activeAtMs);
      this.scheduleFlush();
    } catch (error) {
      this.logger.error(
        `❌ Failed to record active user ${userId} in forum ${forumId}: ${error}`,
      );
    }
  }

  @Interval(SWEEP_INTERVAL_MS)
  public sweep(): Promise<void> {
    return this.enqueue(() => this.publishSnapshot());
  }

  private scheduleFlush() {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      void this.enqueue(() => this.publishSnapshot());
    }, PUBLISH_DEBOUNCE_MS);
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    const task = this.queue.then(work);
    this.queue = task.catch(() => undefined);
    return task;
  }

  // Publishes every forum's active users as one message. Never throws: a failed publish
  // leaves lastPublished untouched, so the next sweep retries.
  private async publishSnapshot(): Promise<void> {
    try {
      const entries = await this.redisCacheService.getActiveUsers(
        Date.now() - this.windowMs,
      );

      const byForum = new Map<string, RecentActiveUser[]>();
      for (const { forumId, userId, activeAtMs } of entries.toSorted(
        (a, b) =>
          b.activeAtMs - a.activeAtMs || a.userId.localeCompare(b.userId),
      )) {
        const users = byForum.get(forumId) ?? [];
        users.push({
          userId,
          lastActiveAt: new Date(activeAtMs).toISOString(),
        });
        byForum.set(forumId, users);
      }

      const forums: RecentActiveForum[] = [...byForum.entries()]
        .toSorted(([a], [b]) => a.localeCompare(b))
        .map(([forumId, users]) => ({ forumId, users }));

      const serialized = JSON.stringify(forums);
      if (serialized === this.lastPublished) return;

      await this.kafkaProducerService.publishRecentActiveUsers({
        windowMinutes: WINDOW_MINUTES,
        forums,
        updatedAt: new Date().toISOString(),
      });
      this.lastPublished = serialized;
      this.logger.log(
        `📢 Recent active users distributed: ${forums.length} forums, ${entries.length} users`,
      );
    } catch (error) {
      this.logger.error(`❌ Failed to publish recent active users: ${error}`);
    }
  }
}
