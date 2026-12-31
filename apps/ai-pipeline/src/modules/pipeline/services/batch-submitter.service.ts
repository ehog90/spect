import type Anthropic from '@anthropic-ai/sdk';
import {
  errorMessage,
  KafkaClientService,
  parseJsonMessage,
  type ResilientConsumer,
  type ResilientProducer,
} from '@ehog90/spect-kafka';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { EachMessagePayload } from 'kafkajs';

import { ClaudeOptions } from '../../claude/config/claude-options';
import { ANTHROPIC } from '../../claude/providers/anthropic.provider';
import type { CommentMessage } from '../types/comment-message';
import type { PipelineStep } from '../types/pipeline-step';
import {
  BATCHES_TOPIC,
  type BatchMessage,
  COMMENTS_TOPIC,
  HANDLER_ATTEMPTS,
  toCustomId,
} from '../types/topics';
import { PipelineService } from './pipeline.service';
import { StepRunner } from './step-runner.service';

/** A batch may have 100 000 requests and 256 MB, and every request carries the system prompt of its step. */
const MAX_BATCH_REQUESTS = 10_000;
/** When the collected comments are sent. */
const BATCH_CRON = process.env.AI_PIPELINE_BATCH_CRON || '*/15 * * * *';

type WaitingRequest = { step: PipelineStep; text: string };

/**
 * With batch processing: collects the comments and sends them to Claude's Message Batches API on the schedule of
 * `AI_PIPELINE_BATCH_CRON`, one request per comment and step, all steps in the same batch. The offsets of the collected comments are committed only once their batch is on the batches
 * topic, so after a restart they are read again. The consumer group is the one of the direct mode, so
 * switching between the modes loses nothing either.
 */
@Injectable()
export class BatchSubmitter implements OnApplicationBootstrap {
  private readonly logger = new Logger(BatchSubmitter.name);
  /** The requests by `custom_id` (step and comment). */
  private readonly waiting = new Map<string, WaitingRequest>();
  /** The next offset to commit by partition. */
  private readonly offsets = new Map<number, string>();
  private consumer: ResilientConsumer | null = null;
  private producer: ResilientProducer | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    @Inject(ANTHROPIC) private readonly anthropic: Anthropic,
    private readonly kafkaClient: KafkaClientService,
    private readonly pipeline: PipelineService,
    private readonly runner: StepRunner,
    private readonly options: ClaudeOptions,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.options.batchProcessing) {
      return;
    }
    this.producer = this.kafkaClient.createProducer({ name: 'batches' });
    // Connected at once: the health check counts an unconnected producer as down. It rejects only on shutdown.
    void this.producer.connect().catch(() => undefined);
    this.consumer = this.kafkaClient.createConsumer({
      groupId: this.kafkaClient.groupId(),
      topics: [COMMENTS_TOPIC],
      autoCommit: false,
      handlerAttempts: HANDLER_ATTEMPTS,
      eachMessage: (payload) => this.collect(payload),
    });
    // Not awaited: it connects in the background and retries until Kafka is reachable.
    void this.consumer.start();
  }

  private async collect({
    partition,
    message,
  }: EachMessagePayload): Promise<void> {
    const comment = await this.pipeline.toRun(
      parseJsonMessage<CommentMessage>(message),
    );
    for (const step of comment?.steps ?? []) {
      this.waiting.set(toCustomId(step.name, comment!.commentId), {
        step,
        text: comment!.text,
      });
    }
    this.offsets.set(partition, String(BigInt(message.offset) + 1n));
    if (this.waiting.size >= MAX_BATCH_REQUESTS) {
      await this.submit();
    }
  }

  /** One at a time. After a failure the comments stay, and go with the next batch. */
  @Cron(BATCH_CRON, { name: 'submit-batch' })
  submit(): Promise<void> {
    this.queue = this.queue.then(async () => {
      try {
        await this.submitWaiting();
      } catch (error) {
        this.logger.error(
          `❌ Could not submit ${this.waiting.size} request(s), trying again with the next batch: ${errorMessage(error)}`,
        );
      }
    });
    return this.queue;
  }

  private async submitWaiting(): Promise<void> {
    const requests = [...this.waiting];
    const offsets = [...this.offsets];
    if (requests.length > 0) {
      for (const step of new Set(requests.map(([, { step }]) => step))) {
        await this.runner.warmCache(step);
      }
      const batch = await this.anthropic.beta.messages.batches.create({
        requests: requests.map(([customId, { step, text }]) => ({
          custom_id: customId,
          params: this.runner.request(step, text),
        })),
      });
      const message: BatchMessage = { batchId: batch.id };
      await this.producer?.sendJson(BATCHES_TOPIC, message, batch.id);
      this.logger.log(
        `📦 Submitted batch ${batch.id} with ${requests.length} request(s)`,
      );
      for (const [customId] of requests) {
        this.waiting.delete(customId);
      }
    }
    if (offsets.length > 0) {
      await this.consumer?.commitOffsets(
        offsets.map(([partition, offset]) => ({
          topic: COMMENTS_TOPIC,
          partition,
          offset,
        })),
      );
      for (const [partition, offset] of offsets) {
        if (this.offsets.get(partition) === offset) {
          this.offsets.delete(partition);
        }
      }
    }
  }
}
