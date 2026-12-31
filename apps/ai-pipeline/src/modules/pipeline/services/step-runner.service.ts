import type Anthropic from '@anthropic-ai/sdk';
import type { AiPipelineStepName } from '@ehog90/spect-entities';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { ClaudeOptions } from '../../claude/config/claude-options';
import { ANTHROPIC } from '../../claude/providers/anthropic.provider';
import type { PipelineStep } from '../types/pipeline-step';

const REQUEST_TIMEOUT_MS = 60_000;

/** Calls Claude for a step of the pipeline, with the step's cached prompt and the comment after it. */
@Injectable()
export class StepRunner {
  private readonly logger = new Logger(StepRunner.name);
  private readonly systems = new Map<
    AiPipelineStepName,
    Anthropic.Beta.BetaTextBlockParam[]
  >();
  private readonly uncachedWarned = new Set<AiPipelineStepName>();

  constructor(
    @Inject(ANTHROPIC) private readonly anthropic: Anthropic,
    private readonly options: ClaudeOptions,
  ) {}

  /** The Claude request of a step for a comment, the same for a direct call and in a batch. */
  request(
    step: PipelineStep,
    text: string,
  ): Anthropic.Beta.Messages.MessageCreateParamsNonStreaming {
    const settings = this.options.step(step.name);
    return {
      model: settings.model,
      max_tokens: settings.maxTokens,
      system: this.system(step.name),
      messages: [{ role: 'user', content: text }],
      output_config: {
        effort: settings.effort as Anthropic.Beta.BetaOutputConfig['effort'],
      },
    };
  }

  /**
   * Writes the step's instructions into the prompt cache (or refreshes them there) without generating anything.
   * Requests of a batch run concurrently and would each write the cache themselves; it cannot be warmed from inside a
   * batch. A failure only costs money, so it is logged and not thrown.
   */
  async warmCache(step: PipelineStep): Promise<void> {
    try {
      await this.anthropic.beta.messages.create(
        { ...this.request(step, '.'), max_tokens: 0 },
        { timeout: REQUEST_TIMEOUT_MS },
      );
    } catch (error) {
      this.logger.warn(
        `⚠️ Could not warm the prompt cache of ${step.name}: ${(error as Error).message}`,
      );
    }
  }

  /** Calls Claude at once. Throws when it is unreachable or its answer is not readable. */
  async run<R>(step: PipelineStep<R>, text: string): Promise<R> {
    const message = await this.anthropic.beta.messages.create(
      this.request(step, text),
      { timeout: REQUEST_TIMEOUT_MS },
    );
    this.logUsage(step, [message.usage]);
    return this.read(step, message);
  }

  /** The step's result in Claude's answer. Throws when the answer is not readable. */
  read<R>(step: PipelineStep<R>, message: Anthropic.Beta.BetaMessage): R {
    if (message.stop_reason === 'refusal') {
      this.logger.warn(
        `Claude refused a comment in ${step.name}; stored as empty`,
      );
      return step.empty();
    }
    const answer = message.content
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join('');
    const result = step.parse(answer);
    if (result === null) {
      throw new Error(
        `Claude did not answer ${step.name} with the expected JSON (stop reason ${message.stop_reason})`,
      );
    }
    return result;
  }

  logUsage(step: PipelineStep, usages: Anthropic.Beta.BetaUsage[]): void {
    const sum = (pick: (usage: Anthropic.Beta.BetaUsage) => number | null) =>
      usages.reduce((total, usage) => total + (pick(usage) ?? 0), 0);
    const read = sum((usage) => usage.cache_read_input_tokens);
    const written = sum((usage) => usage.cache_creation_input_tokens);
    this.logger.log(
      `🧮 ${step.name}: ${usages.length} comment(s), tokens: ${read} from cache, ${written} written to cache, ` +
        `${sum((usage) => usage.input_tokens)} uncached, ${sum((usage) => usage.output_tokens)} output`,
    );
    // The API does not report a prompt that is too short to cache; both counters just stay 0.
    if (
      usages.length > 0 &&
      read === 0 &&
      written === 0 &&
      !this.uncachedWarned.has(step.name)
    ) {
      this.uncachedWarned.add(step.name);
      this.logger.warn(
        `⚠️ The prompt of ${step.name} is not cached: it is probably below the minimum length of ` +
          this.options.step(step.name).model,
      );
    }
  }

  /**
   * The breakpoint is on the instructions, the last part every request of the step shares; the comment comes after
   * it. One hour, because in quiet hours more than five minutes pass between two comments, and batches take longer too.
   */
  private system(
    name: AiPipelineStepName,
  ): Anthropic.Beta.BetaTextBlockParam[] {
    let system = this.systems.get(name);
    if (!system) {
      system = [
        {
          type: 'text',
          text: this.options.step(name).prompt,
          cache_control: { type: 'ephemeral', ttl: '1h' },
        },
      ];
      this.systems.set(name, system);
    }
    return system;
  }
}
