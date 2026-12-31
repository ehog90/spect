import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { createClient } from 'redis';

import { EnabledForums } from './enabled-forums.service';

/** Published by the API whenever a watched forum changes; the payload is the forum's ID, only a signal. */
export const WATCHED_FORUMS_CHANGED_CHANNEL = 'spect:watched-forums-changed';

/** The parts of the Redis client the subscriber uses. */
export type SubscriberClient = Pick<
  ReturnType<typeof createClient>,
  'on' | 'connect' | 'subscribe' | 'quit' | 'isOpen'
>;

/** Injection token of the Redis client the subscriber listens with (a subscribed client can do nothing else). */
export const REDIS_SUBSCRIBER = Symbol('REDIS_SUBSCRIBER');

/** The client of `REDIS_SUBSCRIBER`, at `REDIS_HOST`; reconnects with a backoff of up to 3 seconds. */
export const createSubscriberClient = (): SubscriberClient =>
  createClient({
    url: `redis://${process.env.REDIS_HOST ?? 'localhost'}`,
    socket: {
      reconnectStrategy: (retries) => Math.min(retries * 100, 3000),
    },
  });

/**
 * Reloads the enabled forums when the API signals on Redis that a watched forum changed. Pub/sub is fire and
 * forget, so the forums are also reloaded after every reconnect: a change may have been missed while Redis was away.
 * The service starts without Redis too (the forums are loaded from MongoDB at the start); it connects in the
 * background and keeps retrying.
 */
@Injectable()
export class ForumChangesSubscriber
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ForumChangesSubscriber.name);
  /** The first `ready` follows the load at the start; only the later ones are reconnects. */
  private connectedBefore = false;

  constructor(
    private readonly forums: EnabledForums,
    @Inject(REDIS_SUBSCRIBER) private readonly client: SubscriberClient,
  ) {}

  onApplicationBootstrap(): void {
    this.client.on('error', (error: Error) =>
      this.logger.warn(`⚠️ Redis: ${error.message}`),
    );
    this.client.on('ready', () => this.onReady());
    // Not awaited: the client retries in the background until Redis is reachable.
    void this.start();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.isOpen) {
      await this.client.quit().catch(() => undefined);
    }
  }

  private async start(): Promise<void> {
    try {
      await this.client.connect();
      // The client subscribes again by itself after a reconnect.
      await this.client.subscribe(WATCHED_FORUMS_CHANGED_CHANNEL, (forumId) =>
        this.onSignal(forumId),
      );
      this.logger.log(`📣 Subscribed to ${WATCHED_FORUMS_CHANGED_CHANNEL}`);
    } catch (error) {
      this.logger.error(
        `❌ Could not subscribe to ${WATCHED_FORUMS_CHANGED_CHANNEL}; forum changes apply after a restart: ` +
          (error as Error).message,
      );
    }
  }

  private onSignal(forumId: string): void {
    void this.forums.reload(`forum ${forumId} changed`);
  }

  private onReady(): void {
    if (this.connectedBefore) {
      this.logger.log(
        '🔌 Redis reconnected; reloading in case a change was missed',
      );
      void this.forums.reload('redis reconnect');
    }
    this.connectedBefore = true;
  }
}
