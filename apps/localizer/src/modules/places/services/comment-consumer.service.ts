import { KafkaClientService, parseJsonMessage } from '@ehog90/spect-kafka';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { EachMessagePayload } from 'kafkajs';

import { LocalizerOptions } from '../../claude/config/localizer-options';
import type { CommentMessage } from '../types/comment-message';
import {
  COMMENTS_TOPIC,
  HANDLER_ATTEMPTS,
  HEARTBEAT_INTERVAL_MS,
} from '../types/topics';
import { CommentPlacesService } from './comment-places.service';
import { PlaceExtractor } from './place-extractor.service';

/** Without batch processing: analyses every comment at once, one at a time. */
@Injectable()
export class CommentConsumer implements OnApplicationBootstrap {
  constructor(
    private readonly kafkaClient: KafkaClientService,
    private readonly places: CommentPlacesService,
    private readonly extractor: PlaceExtractor,
    private readonly options: LocalizerOptions,
  ) {}

  onApplicationBootstrap(): void {
    if (this.options.batchProcessing) {
      return;
    }
    // Not awaited: the consumer connects in the background and retries until Kafka is reachable.
    void this.kafkaClient
      .createConsumer({
        groupId: this.kafkaClient.groupId(),
        topics: [COMMENTS_TOPIC],
        handlerAttempts: HANDLER_ATTEMPTS,
        eachMessage: (payload) => this.handle(payload),
      })
      .start();
  }

  private async handle({
    message,
    heartbeat,
  }: EachMessagePayload): Promise<void> {
    const comment = await this.places.toAnalyse(
      parseJsonMessage<CommentMessage>(message),
    );
    if (!comment) {
      return;
    }
    const timer = setInterval(
      () => void heartbeat().catch(() => undefined),
      HEARTBEAT_INTERVAL_MS,
    );
    try {
      const places = await this.extractor.extract(comment.text);
      await this.places.store(comment.commentId, places);
    } finally {
      clearInterval(timer);
    }
  }
}
