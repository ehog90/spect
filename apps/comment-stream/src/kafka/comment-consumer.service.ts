import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  KafkaClientService,
  parseJsonMessage,
  type ResilientConsumer,
} from '@ehog90/spect-kafka';
import type { KafkaMessage } from 'kafkajs';
import { LiveEventsGateway } from '../gateway/live-events.gateway.js';
import type {
  Comment,
  SavedMedia,
  TickEvent,
  Vote,
} from '../types/live-events.types.js';

const TOPIC_EMOJIS: Record<string, string> = {
  comments: '💬',
  saved_media: '🖼️',
  ticks: '⏱️',
  votes: '🗳️',
  regorings: '🔁',
};

const TOPICS = Object.keys(TOPIC_EMOJIS);

@Injectable()
export class CommentConsumerService implements OnModuleInit {
  private readonly logger = new Logger(CommentConsumerService.name);
  private readonly consumer: ResilientConsumer;

  // The consumer reconnects and restarts on its own; KafkaClientService stops it on shutdown.
  constructor(
    private readonly liveEventsGateway: LiveEventsGateway,
    kafkaClient: KafkaClientService,
  ) {
    this.consumer = kafkaClient.createConsumer({
      groupId: kafkaClient.groupId(),
      topics: TOPICS,
      fromBeginning: false,
      eachMessage: ({ topic, message }) => this.handleMessage(topic, message),
    });
  }

  onModuleInit(): void {
    void this.consumer.start();
  }

  private handleMessage(topic: string, message: KafkaMessage): void {
    const payload = parseJsonMessage<unknown>(message);
    if (payload === null) {
      this.logger.warn(
        `⚠️ Ignoring malformed ${topic} message at offset ${message.offset}`,
      );
      return;
    }

    switch (topic) {
      case 'comments':
        this.liveEventsGateway.emitComment(payload as Comment);
        break;
      case 'saved_media':
        this.liveEventsGateway.emitSavedMedia(payload as SavedMedia);
        break;
      case 'votes':
        this.liveEventsGateway.emitVote(payload as Vote);
        break;
      case 'ticks':
        this.liveEventsGateway.emitTick(payload as TickEvent);
        break;
      case 'regorings':
        this.liveEventsGateway.emitRegoring(payload as Comment);
        break;
    }
  }
}
