import Anthropic from '@anthropic-ai/sdk';
import {
  errorMessage,
  KafkaClientService,
  parseJsonMessage,
  type ResilientConsumer,
} from '@ehog90/spect-kafka';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { EachMessagePayload } from 'kafkajs';

import { ANTHROPIC } from '../../claude/providers/anthropic.provider';
import type { PipelineStep } from '../types/pipeline-step';
import {
  BATCHES_TOPIC,
  type BatchMessage,
  fromCustomId,
} from '../types/topics';
import { PipelineService } from './pipeline.service';
import { StepRunner } from './step-runner.service';

type PendingBatch = { batchId: string | null; done: boolean };

/**
 * Holds the submitted Claude batches of the batches topic and checks them every minute. A batch is committed when its
 * results and those of all earlier batches are stored, so after a restart the open ones are read again. Runs without
 * batch processing too: batches submitted before it was switched off still have to be stored.
 */
@Injectable()
export class BatchResultsConsumer implements OnApplicationBootstrap {
  private readonly logger = new Logger(BatchResultsConsumer.name);
  private readonly consumer: ResilientConsumer;
  /** The uncommitted batches by partition and offset, in the order they were read. */
  private readonly pending = new Map<number, Map<string, PendingBatch>>();
  private checking = false;

  constructor(
    @Inject(ANTHROPIC) private readonly anthropic: Anthropic,
    kafkaClient: KafkaClientService,
    private readonly pipeline: PipelineService,
    private readonly runner: StepRunner,
  ) {
    this.consumer = kafkaClient.createConsumer({
      groupId: kafkaClient.groupId('batches'),
      topics: [BATCHES_TOPIC],
      // A batch submitted before this group first joined must not be missed.
      fromBeginning: true,
      autoCommit: false,
      eachMessage: (payload) => this.add(payload),
    });
  }

  onApplicationBootstrap(): void {
    void this.consumer.start();
  }

  /** A batch that cannot be checked or stored (Claude or a step's store is down) is tried again the next time. */
  @Cron(CronExpression.EVERY_MINUTE, { name: 'check-batches' })
  async check(): Promise<void> {
    if (this.checking) {
      return;
    }
    this.checking = true;
    try {
      for (const batches of this.pending.values()) {
        for (const batch of batches.values()) {
          if (!batch.done) {
            batch.done = await this.tryStore(batch.batchId);
          }
        }
      }
      await this.commit();
    } finally {
      this.checking = false;
    }
  }

  private add({ partition, message }: EachMessagePayload): void {
    const batches =
      this.pending.get(partition) ?? new Map<string, PendingBatch>();
    this.pending.set(partition, batches);
    // Read again after a rebalance: what is known about it stays.
    if (!batches.has(message.offset)) {
      const batchId = parseJsonMessage<BatchMessage>(message)?.batchId ?? null;
      batches.set(message.offset, { batchId, done: batchId === null });
    }
  }

  /** True when there is nothing left to do with the batch. */
  private async tryStore(batchId: string | null): Promise<boolean> {
    if (batchId === null) {
      return true;
    }
    try {
      const batch =
        await this.anthropic.beta.messages.batches.retrieve(batchId);
      if (batch.processing_status !== 'ended') {
        return false;
      }
      await this.storeResults(batchId);
      return true;
    } catch (error) {
      if (error instanceof Anthropic.NotFoundError) {
        this.logger.error(`❌ Batch ${batchId} no longer exists, given up`);
        return true;
      }
      this.logger.warn(
        `⚠️ Could not store batch ${batchId}, trying again: ${errorMessage(error)}`,
      );
      return false;
    }
  }

  private async storeResults(batchId: string): Promise<void> {
    // Read to the end first: geocoding is slow, and the download would time out meanwhile.
    const results: Anthropic.Beta.Messages.Batches.BetaMessageBatchIndividualResponse[] =
      [];
    for await (const result of await this.anthropic.beta.messages.batches.results(
      batchId,
    )) {
      results.push(result);
    }

    const usages = new Map<PipelineStep, Anthropic.Beta.BetaUsage[]>();
    let failed = 0;
    for (const { custom_id: customId, result } of results) {
      const target = fromCustomId(customId);
      const step = target ? this.pipeline.step(target.step) : undefined;
      if (!target || !step || result.type !== 'succeeded') {
        failed++;
        continue;
      }
      usages.set(step, [...(usages.get(step) ?? []), result.message.usage]);
      let value;
      try {
        value = this.runner.read(step, result.message);
      } catch {
        failed++;
        continue;
      }
      // Stored already when an earlier attempt failed halfway.
      if (await step.isPending(target.commentId)) {
        await step.store(target.commentId, value);
      }
    }
    for (const [step, stepUsages] of usages) {
      this.runner.logUsage(step, stepUsages);
    }
    this.logger.log(
      `📬 Batch ${batchId} is stored: ${results.length - failed} request(s) done, ${failed} failed`,
    );
  }

  /** Commits the finished batches up to the first open one of each partition. */
  private async commit(): Promise<void> {
    for (const [partition, batches] of this.pending) {
      const finished: string[] = [];
      for (const [offset, batch] of batches) {
        if (!batch.done) {
          break;
        }
        finished.push(offset);
      }
      const last = finished.at(-1);
      if (last === undefined) {
        continue;
      }
      try {
        await this.consumer.commitOffsets([
          {
            topic: BATCHES_TOPIC,
            partition,
            offset: String(BigInt(last) + 1n),
          },
        ]);
        finished.forEach((offset) => batches.delete(offset));
      } catch (error) {
        this.logger.warn(
          `⚠️ Could not commit the stored batches, trying again: ${errorMessage(error)}`,
        );
      }
    }
  }
}
