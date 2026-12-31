import { KafkaClientService, parseJsonMessage } from '@ehog90/spect-kafka';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { EachMessagePayload } from 'kafkajs';

import { ClaudeOptions } from '../../claude/config/claude-options';
import type { CommentMessage } from '../types/comment-message';
import {
  COMMENTS_TOPIC,
  HANDLER_ATTEMPTS,
  HEARTBEAT_INTERVAL_MS,
} from '../types/topics';
import { PipelineService } from './pipeline.service';
import { StepRunner } from './step-runner.service';

/** Without batch processing: runs the steps of every comment at once, one comment and one step at a time. */
@Injectable()
export class CommentConsumer implements OnApplicationBootstrap {
  constructor(
    private readonly kafkaClient: KafkaClientService,
    private readonly pipeline: PipelineService,
    private readonly runner: StepRunner,
    private readonly options: ClaudeOptions,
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
    const comment = await this.pipeline.toRun(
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
      // A failing step throws: the message is retried, and the steps stored already are skipped then.
      for (const step of comment.steps) {
        const result = await this.runner.run(step, comment.text);
        await step.store(comment.commentId, result);
      }
    } finally {
      clearInterval(timer);
    }
  }
}
