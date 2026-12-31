import type { AiPipelineStepName } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const env = (name: string): string | undefined =>
  process.env[name] || undefined;

const positiveInt = (value: string | undefined): number | undefined => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

/** How Claude is called for one step of the pipeline. */
export type StepSettings = {
  model: string;
  /** Output token limit per comment, thinking included. */
  maxTokens: number;
  effort: string;
  /** The instructions; the same bytes in every request, so the prompt cache hits. */
  prompt: string;
};

/**
 * Settings of the pipeline from environment variables. The Claude connection is set up by its provider.
 *
 * A step reads `AI_PIPELINE_<STEP>_<SETTING>` first, then `AI_PIPELINE_<SETTING>`, then the default. For example the
 * geolocation step uses `AI_PIPELINE_GEOLOCATION_MODEL`, else `AI_PIPELINE_MODEL`, else `claude-haiku-5-5`.
 */
@Injectable()
export class ClaudeOptions {
  /**
   * Send the comments through Claude's Message Batches API (half the price, results within a day) instead of one by
   * one at once, from `AI_PIPELINE_BATCH_PROCESSING` (`true` or `false`, the default). Applies to every step.
   */
  readonly batchProcessing =
    env('AI_PIPELINE_BATCH_PROCESSING')?.trim().toLowerCase() === 'true';

  /**
   * The folder of the step prompts (`<step>.md`), from `AI_PIPELINE_PROMPTS_DIR` (default: `prompts` in the app's
   * folder).
   */
  readonly promptsDir =
    env('AI_PIPELINE_PROMPTS_DIR') ??
    // dist/modules/claude/config → the app root, where prompts/ ships.
    join(__dirname, '..', '..', '..', '..', 'prompts');

  private readonly steps = new Map<AiPipelineStepName, StepSettings>();

  /** The settings of a step. The prompt is read once: an edit applies after a restart. */
  step(name: AiPipelineStepName): StepSettings {
    let settings = this.steps.get(name);
    if (!settings) {
      const setting = (key: string): string | undefined =>
        env(`AI_PIPELINE_${name.toUpperCase()}_${key}`) ??
        env(`AI_PIPELINE_${key}`);
      settings = {
        model: setting('MODEL') ?? 'claude-haiku-5-5',
        maxTokens: positiveInt(setting('MAX_TOKENS')) ?? 4000,
        effort: setting('EFFORT') ?? 'low',
        prompt: readFileSync(join(this.promptsDir, `${name}.md`), 'utf8'),
      };
      this.steps.set(name, settings);
    }
    return settings;
  }
}
