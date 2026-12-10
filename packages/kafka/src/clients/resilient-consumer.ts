import { Logger } from '@nestjs/common';
import type {
  Consumer,
  ConsumerConfig,
  EachMessagePayload,
  TopicPartitionOffsetAndMetadata,
} from 'kafkajs';

import {
  Backoff,
  errorMessage,
  sleep,
  type BackoffOptions,
} from '../utils/backoff';

export type ConsumerStatus =
  'idle' | 'connecting' | 'running' | 'restarting' | 'stopped';

export type ResilientConsumerOptions = {
  groupId: string;
  topics: string[];
  fromBeginning?: boolean;
  /** kafkajs auto commit (default true). With false, commit through `commitOffsets`. */
  autoCommit?: boolean;
  /**
   * Runs after connecting and before subscribing, every time the consumer is (re)started from scratch.
   * A failure counts as a failed start and is retried.
   */
  beforeRun?: () => Promise<void>;
  eachMessage: (payload: EachMessagePayload) => Promise<void> | void;
  /**
   * How many times a message is handed to `eachMessage` before it is logged and skipped (default 3).
   * Skipping keeps one bad message from blocking its partition forever.
   */
  handlerAttempts?: number;
  /** Delays between restarts after a crash. */
  backoff?: BackoffOptions;
  /** Other kafkajs consumer settings (session timeout, heartbeat, ...). */
  consumerConfig?: Omit<ConsumerConfig, 'groupId' | 'retry'>;
};

const DEFAULT_HANDLER_ATTEMPTS = 3;
const HANDLER_RETRY_DELAY_MS = 500;

/**
 * A kafkajs consumer that keeps itself running:
 * - the first connect, subscribe and run are retried with exponential backoff until they succeed;
 * - after a retriable crash kafkajs restarts the consumer itself, after the backoff delay;
 * - after a non-retriable crash (which kafkajs never restarts) a fresh consumer is started, after the backoff delay;
 * - a message whose handler keeps failing is logged and skipped instead of crashing the consumer.
 */
export class ResilientConsumer {
  private readonly logger: Logger;
  private readonly backoff: Backoff;
  private readonly stopController = new AbortController();
  private consumer: Consumer | null = null;
  private loop: Promise<void> | null = null;
  private currentStatus: ConsumerStatus = 'idle';
  private resolveFirstRun!: () => void;
  private readonly firstRun = new Promise<void>((resolve) => {
    this.resolveFirstRun = resolve;
  });

  constructor(
    private readonly createConsumer: (config: ConsumerConfig) => Consumer,
    private readonly options: ResilientConsumerOptions,
  ) {
    this.logger = new Logger(`KafkaConsumer:${options.groupId}`);
    this.backoff = new Backoff(options.backoff);
  }

  public get groupId(): string {
    return this.options.groupId;
  }

  public get status(): ConsumerStatus {
    return this.currentStatus;
  }

  public get isRunning(): boolean {
    return this.currentStatus === 'running';
  }

  private get stopped(): boolean {
    return this.stopController.signal.aborted;
  }

  /**
   * Starts consuming in the background. The returned promise resolves once the consumer runs for the first time
   * (or when it is stopped before that); it never rejects. Await it only if the caller must wait for Kafka.
   */
  public start(): Promise<void> {
    if (this.loop) return this.firstRun;
    this.loop = this.runLoop();
    return this.firstRun;
  }

  /** Commits offsets on the current consumer (for `autoCommit: false`). */
  public async commitOffsets(
    offsets: TopicPartitionOffsetAndMetadata[],
  ): Promise<void> {
    if (!this.consumer) {
      throw new Error(`Consumer ${this.groupId} is not running`);
    }
    await this.consumer.commitOffsets(offsets);
  }

  /** Stops the consumer and its restarts. Waits for the message being handled. Idempotent. */
  public async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopController.abort();
    this.currentStatus = 'stopped';
    this.resolveFirstRun();
    // The loop disconnects a consumer that is still connecting once it notices the stop.
    const consumer = this.consumer;
    this.consumer = null;
    await consumer?.disconnect().catch((error: unknown) => {
      this.logger.warn(`⚠️ Disconnect failed: ${errorMessage(error)}`);
    });
  }

  private async runLoop(): Promise<void> {
    const { topics } = this.options;
    while (!this.stopped) {
      const consumer = this.newConsumer();
      // Settles when kafkajs gives up on this consumer (a crash it does not restart from).
      const fatalCrash = new Promise<Error>((resolve) => {
        consumer.on(consumer.events.CRASH, ({ payload }) => {
          if (!payload.restart) resolve(payload.error);
        });
      });
      this.consumer = consumer;
      this.currentStatus =
        this.currentStatus === 'idle' ? 'connecting' : 'restarting';

      try {
        await this.startConsumer(consumer);
        if (!this.stopped) {
          this.logger.log(`🚀 Consuming ${topics.join(', ')}`);
          this.resolveFirstRun();
          const error = await Promise.race([fatalCrash, this.whenStopped()]);
          if (error) {
            this.logger.error(
              `❌ Consumer crashed and kafkajs will not restart it: ${error.message}`,
            );
          }
        }
      } catch (error) {
        if (!this.stopped) {
          this.logger.warn(
            `⚠️ Consumer for ${topics.join(', ')} failed to start: ${errorMessage(error)}`,
          );
        }
      }

      // stop() disconnects the consumer it finds; only disconnect one it did not take over.
      if (this.consumer === consumer) {
        this.consumer = null;
        await consumer.disconnect().catch(() => undefined);
      }
      if (this.stopped) break;

      this.currentStatus = 'restarting';
      const delay = this.backoff.next();
      this.logger.warn(`🔁 Restarting the consumer in ${delay}ms`);
      await sleep(delay, this.stopController.signal);
    }
  }

  // Each step bails out once stopped, so a stop during startup does not subscribe or run.
  private async startConsumer(consumer: Consumer): Promise<void> {
    await consumer.connect();
    if (this.stopped) {
      // stop() may have disconnected it while connect was still in flight.
      await consumer.disconnect().catch(() => undefined);
      return;
    }
    await this.options.beforeRun?.();
    if (this.stopped) return;
    await consumer.subscribe({
      topics: this.options.topics,
      fromBeginning: this.options.fromBeginning ?? false,
    });
    if (this.stopped) return;
    await consumer.run({
      autoCommit: this.options.autoCommit ?? true,
      eachMessage: (payload) => this.handleMessage(payload),
    });
  }

  private newConsumer(): Consumer {
    const consumer = this.createConsumer({
      ...this.options.consumerConfig,
      groupId: this.options.groupId,
      retry: {
        // Only consulted for retriable crashes; kafkajs restarts the consumer once this resolves to true.
        restartOnFailure: async (error) => {
          if (this.stopped) return false;
          this.currentStatus = 'restarting';
          const delay = this.backoff.next();
          this.logger.warn(
            `🔁 Consumer crashed, kafkajs restarts it in ${delay}ms: ${errorMessage(error)}`,
          );
          await sleep(delay, this.stopController.signal);
          return !this.stopped;
        },
      },
    });
    consumer.on(consumer.events.GROUP_JOIN, ({ payload }) => {
      if (this.stopped) return;
      this.currentStatus = 'running';
      this.backoff.reset();
      const assigned = topicsOf(payload.memberAssignment);
      const message = `Joined group ${payload.groupId} (leader: ${payload.isLeader}, ${payload.duration}ms): ${assigned || 'no partitions assigned'}`;
      if (assigned) {
        this.logger.log(message);
      } else {
        this.logger.warn(message);
      }
    });
    consumer.on(consumer.events.REBALANCING, () => {
      if (!this.stopped) this.logger.warn('⚖️ Group is rebalancing');
    });
    return consumer;
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const attempts = Math.max(
      1,
      this.options.handlerAttempts ?? DEFAULT_HANDLER_ATTEMPTS,
    );
    const { topic, partition, message } = payload;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        await this.options.eachMessage(payload);
        return;
      } catch (error) {
        if (attempt === attempts || this.stopped) {
          this.logger.error(
            `❌ Skipping ${topic}[${partition}]@${message.offset} after ${attempt} failed attempt(s): ${errorMessage(error)}`,
          );
          return;
        }
        await sleep(
          HANDLER_RETRY_DELAY_MS * attempt,
          this.stopController.signal,
        );
        await payload.heartbeat().catch(() => undefined);
      }
    }
  }

  private whenStopped(): Promise<undefined> {
    const signal = this.stopController.signal;
    return new Promise((resolve) => {
      if (signal.aborted) return resolve(undefined);
      signal.addEventListener('abort', () => resolve(undefined), {
        once: true,
      });
    });
  }
}

function topicsOf(assignment: Record<string, number[]>): string {
  return Object.entries(assignment)
    .filter(([, partitions]) => partitions.length > 0)
    .map(([topic, partitions]) => `${topic} [${partitions.join(',')}]`)
    .join(', ');
}
