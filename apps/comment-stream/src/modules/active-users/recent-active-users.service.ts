import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  KafkaClientService,
  parseJsonMessage,
  type ResilientConsumer,
  type ResilientProducer,
} from '@ehog90/spect-kafka';
import type { KafkaMessage } from 'kafkajs';
import { readLatestSnapshot } from '../../kafka/read-latest-snapshot.js';
import type {
  Comment,
  RecentActiveUsersMessage,
} from '../../types/live-events.types.js';
import { ActiveUsersStore } from './active-users.store.js';

const TOPIC = 'recent_active_users';
const MESSAGE_KEY = 'recent_active_users';
const COMMENTS_TOPIC = 'comments';
const DEBOUNCE_MS = 1000;
const SWEEP_INTERVAL_MS = 60_000;
const RETRY_DELAY_MS = 2000;

type CommitOffset = { topic: string; partition: number; offset: string };

@Injectable()
export class RecentActiveUsersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecentActiveUsersService.name);
  private readonly producer: ResilientProducer;
  private readonly consumer: ResilientConsumer;

  // Next offset to commit per partition. Commits happen only after a publish, so a restart replays what was never published.
  private readonly processedOffsets = new Map<number, bigint>();
  private seeded = false;
  private pending = false;
  private firstSweepDone = false;
  private shuttingDown = false;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  private publishQueue: Promise<void> = Promise.resolve();

  // The producer and the consumer reconnect and restart on their own.
  constructor(
    private readonly store: ActiveUsersStore,
    private readonly kafkaClient: KafkaClientService,
  ) {
    this.producer = kafkaClient.createProducer({ name: 'recent-active-users' });
    this.consumer = kafkaClient.createConsumer({
      groupId: kafkaClient.groupId('active-users'),
      topics: [COMMENTS_TOPIC],
      fromBeginning: false,
      autoCommit: false,
      eachMessage: ({ partition, message }) =>
        this.handleCommentMessage(partition, message),
    });
  }

  onModuleInit(): void {
    void this.start();
  }

  async onModuleDestroy(): Promise<void> {
    this.shuttingDown = true;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    await this.consumer.stop();
    await this.producer.disconnect();
  }

  private async start(): Promise<void> {
    try {
      await this.producer.connect();
    } catch {
      return; // stopped before Kafka was reachable
    }

    // Publishing waits for the seed, so a restart never overwrites the last state with a partial one.
    const seeded = await this.retry('seed state', () => this.seedFromTopic());
    if (!seeded) return;
    this.seeded = true;

    this.sweepTimer = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
    await this.consumer.start();
  }

  private async retry(
    step: string,
    action: () => Promise<void>,
  ): Promise<boolean> {
    while (!this.shuttingDown) {
      try {
        await action();
        return true;
      } catch (error) {
        this.logger.warn(
          `⚠️ Recent active users ${step} failed, retrying in ${RETRY_DELAY_MS}ms: ${errorMessage(error)}`,
        );
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
    return false;
  }

  private async seedFromTopic(): Promise<void> {
    const snapshot = await readLatestSnapshot<RecentActiveUsersMessage>(
      this.kafkaClient,
      TOPIC,
      'recent-active-users',
    );
    if (snapshot) {
      this.store.seed(snapshot);
    }
    this.logger.log(
      `📥 Seeded recent active users: ${snapshot ? `last state from ${snapshot.updatedAt}` : 'no previous state'}`,
    );
  }

  private handleCommentMessage(partition: number, message: KafkaMessage): void {
    this.processedOffsets.set(partition, BigInt(message.offset) + 1n);
    const comment = parseComment(message);
    if (comment && this.recordCommentActivity(comment)) {
      this.markChanged();
    }
  }

  // Returns true only when the comment moved a user's latest activity forward.
  private recordCommentActivity(comment: Comment): boolean {
    const userId = comment.commentBody?.author?.userId;
    if (!comment.forumId || !userId) {
      return false;
    }
    const activeAtMs = new Date(comment.commentBody.time).getTime();
    return this.store.recordActivity(comment.forumId, userId, activeAtMs);
  }

  // Debounced: a burst of comments produces at most one publish per window.
  private markChanged(): void {
    this.pending = true;
    if (this.debounceTimer) return;
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.publish();
    }, DEBOUNCE_MS);
  }

  private sweep(): void {
    if (this.store.prune()) {
      this.pending = true;
    }
    if (!this.firstSweepDone) {
      this.firstSweepDone = true;
      this.pending = true;
    }
    void this.publish();
  }

  // Publishes run one at a time, so a slow send never overlaps the next one.
  private publish(): Promise<void> {
    this.publishQueue = this.publishQueue.then(() => this.publishPending());
    return this.publishQueue;
  }

  private async publishPending(): Promise<void> {
    if (!this.pending || !this.seeded || this.shuttingDown) return;
    this.pending = false;

    const message = this.store.buildMessage();
    const offsets = this.snapshotOffsets();
    try {
      await this.producer.sendJson(TOPIC, message, MESSAGE_KEY);
    } catch (error) {
      this.pending = true;
      this.logger.warn(
        `⚠️ Failed to publish recent active users, retrying on next sweep: ${errorMessage(error)}`,
      );
      return;
    }

    const userCount = message.forums.reduce(
      (total, forum) => total + forum.users.length,
      0,
    );
    this.logger.log(
      `📤 Published recent active users: ${message.forums.length} forums, ${userCount} users`,
    );
    await this.commitOffsets(offsets);
  }

  private snapshotOffsets(): CommitOffset[] {
    return [...this.processedOffsets].map(([partition, offset]) => ({
      topic: COMMENTS_TOPIC,
      partition,
      offset: offset.toString(),
    }));
  }

  private async commitOffsets(offsets: CommitOffset[]): Promise<void> {
    if (offsets.length === 0) return;
    try {
      await this.consumer.commitOffsets(offsets);
    } catch (error) {
      // Replaying these comments later is harmless because updates only move forward.
      this.logger.warn(
        `⚠️ Failed to commit comment offsets after publish: ${errorMessage(error)}`,
      );
    }
  }
}

function parseComment(message: KafkaMessage): Comment | null {
  return parseJsonMessage<Comment>(message);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
