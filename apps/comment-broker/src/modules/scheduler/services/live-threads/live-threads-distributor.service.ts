import { Injectable, Logger } from '@nestjs/common';

import { KafkaProducerService } from '../../../kafka/services/kafka-producer/kafka-producer.service';
import {
  LiveThread,
  RedisCacheService,
} from '../../../redis-cache/services/redis-cache/redis-cache.service';

// Distributes the set of live-streamed threads to Redis and notifies consumers via Kafka.
@Injectable()
export class LiveThreadsDistributorService {
  private readonly logger = new Logger(LiveThreadsDistributorService.name);
  // undefined until the first successful publish, so the first sync always notifies consumers.
  private lastPublished?: Set<string>;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly redisCacheService: RedisCacheService,
    private readonly kafkaProducerService: KafkaProducerService,
  ) {}

  // Syncs are serialized so snapshots reach Redis and Kafka in order.
  public distribute(threads: LiveThread[]): Promise<void> {
    const task = this.queue.then(() => this.doDistribute(threads));
    this.queue = task;
    return task;
  }

  private async doDistribute(threads: LiveThread[]) {
    const sorted = [...threads].sort((a, b) =>
      a.threadId.localeCompare(b.threadId),
    );
    const current = new Set(sorted.map((t) => t.threadId));
    try {
      // Always written (even if unchanged) to refresh the key's TTL.
      await this.redisCacheService.setLiveThreads(sorted);

      const previous = this.lastPublished;
      const added = [...current].filter((id) => !previous?.has(id));
      const removed = previous
        ? [...previous].filter((id) => !current.has(id))
        : [];
      if (previous && added.length === 0 && removed.length === 0) return;

      await this.kafkaProducerService.publishLiveThreads({
        threads: sorted,
        added,
        removed,
        updatedAt: new Date().toISOString(),
      });
      this.lastPublished = current;
      this.logger.log(
        `📢 Live threads distributed: ${current.size} live, ${added.length} added, ${removed.length} removed`,
      );
    } catch (error) {
      // lastPublished is left untouched, so the next sync retries the notification.
      this.logger.error(`❌ Failed to distribute live threads: ${error}`);
    }
  }
}
