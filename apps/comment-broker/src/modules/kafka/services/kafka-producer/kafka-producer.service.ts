import {
  DisqusComment,
  DisqusVote,
  LiveTypingBody,
} from '@ehog90/spect-entities';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Kafka, Partitioners, Producer } from 'kafkajs';

import { wait } from '../../../../utils/wait';

export enum KafkaTopic {
  COMMENTS_RAW = 'comments_raw',
  VOTES_RAW = 'votes_raw',
  TYPING_RAW = 'typing_raw',
  LIVE_THREADS = 'live_threads',
  BACKFILL_PROGRESS = 'backfill_progress',
  RECENT_ACTIVE_USERS = 'recent_active_users',
  CHECK_OUTDATED_USERS = 'check_outdated_users',
}

// Constant key keeps every snapshot on one partition (ordered) and makes the topic compactable.
export const LIVE_THREADS_MESSAGE_KEY = 'live_threads';
export const BACKFILL_PROGRESS_MESSAGE_KEY = 'backfill_progress';

export type BackfillProgressStatus =
  | 'started'
  | 'in_progress'
  | 'completed'
  | 'failed';

export type BackfillProgressForum = {
  forumId: string;
  count: number;
  completed: boolean;
};

export type BackfillProgressMessage = {
  backfillId: string;
  status: BackfillProgressStatus;
  hours: number;
  startedAt: string;
  earliestTime: string;
  updatedAt: string;
  finishedAt: string | null;
  forumsTotal: number;
  forumsCompleted: number;
  totalComments: number;
  forums: BackfillProgressForum[];
  error: string | null;
};

export type RecentActiveUser = {
  userId: string;
  lastActiveAt: string;
};

export type RecentActiveForum = {
  forumId: string;
  users: RecentActiveUser[];
};

export type RecentActiveUsersMessage = {
  windowMinutes: number;
  forums: RecentActiveForum[];
  updatedAt: string;
};

export type LiveThread = { threadId: string; forumId: string };

export type LiveThreadsMessage = {
  threads: LiveThread[];
  added: string[];
  removed: string[];
  updatedAt: string;
};

export type CheckOutdatedUsersMessage = {
  hours: number;
  requestedAt: string;
};

export const CHECK_OUTDATED_USERS_MESSAGE_KEY = 'check_outdated_users';

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private readonly brokers = (
    process.env.KAFKA_BROKERS ?? 'localhost:9094'
  ).split(',');

  private readonly kafka = new Kafka({
    clientId: 'spect-comment-broker',
    brokers: this.brokers,
  });

  private readonly producer: Producer = this.kafka.producer({
    createPartitioner: Partitioners.LegacyPartitioner,
  });

  public async onModuleInit() {
    await this.connectWithRetry();
  }

  public async onModuleDestroy() {
    await this.producer.disconnect();
  }

  public async publishComment(comment: DisqusComment) {
    await this.publish(
      KafkaTopic.COMMENTS_RAW,
      comment.commentBody.disqusId,
      comment,
    );
  }

  public async publishVote(vote: DisqusVote) {
    await this.publish(KafkaTopic.VOTES_RAW, vote.voteId, vote);
  }

  public async publishTyping(typing: LiveTypingBody, forumId: string) {
    await this.publish(KafkaTopic.TYPING_RAW, typing.thread, {
      ...typing,
      forumId,
    });
  }

  public async publishLiveThreads(message: LiveThreadsMessage) {
    await this.publish(
      KafkaTopic.LIVE_THREADS,
      LIVE_THREADS_MESSAGE_KEY,
      message,
    );
  }

  public async publishBackfillProgress(message: BackfillProgressMessage) {
    await this.publish(
      KafkaTopic.BACKFILL_PROGRESS,
      BACKFILL_PROGRESS_MESSAGE_KEY,
      message,
    );
  }

  // Fixed key: the whole dataset is one message, so the latest one survives log compaction.
  public async publishRecentActiveUsers(message: RecentActiveUsersMessage) {
    await this.publish(
      KafkaTopic.RECENT_ACTIVE_USERS,
      'recent_active_users',
      message,
    );
  }

  // Fixed key keeps every command on one partition (ordered) and makes the topic compactable.
  public async publishCheckOutdatedUsers(message: CheckOutdatedUsersMessage) {
    await this.publish(
      KafkaTopic.CHECK_OUTDATED_USERS,
      CHECK_OUTDATED_USERS_MESSAGE_KEY,
      message,
    );
  }

  private async publish(topic: KafkaTopic, key: string, value: unknown) {
    await this.producer.send({
      topic,
      messages: [{ key, value: JSON.stringify(value) }],
    });
  }

  // Kafka may not be ready yet (e.g. broker still starting up) when this service connects.
  private async connectWithRetry(
    retryDelayMs = 2000,
    maxRetryDelayMs = 30_000,
  ): Promise<void> {
    let delay = retryDelayMs;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        await this.producer.connect();
        this.logger.log(`Connected to kafka: ${this.brokers.join(',')}`);
        return;
      } catch (error) {
        this.logger.error(
          `Failed to connect to kafka: ${error}. Retrying in ${delay}ms`,
        );
        await wait(delay);
        delay = Math.min(delay * 2, maxRetryDelayMs);
      }
    }
  }
}
