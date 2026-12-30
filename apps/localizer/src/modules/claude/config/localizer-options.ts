import { Injectable } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const env = (name: string): string | undefined =>
  process.env[name] || undefined;

const positiveInt = (value: string | undefined): number | undefined => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

/** Settings of the place extraction, from environment variables. The Claude connection is set up by its provider. */
@Injectable()
export class LocalizerOptions {
  /** Model ID, from `LOCALIZER_MODEL`. Behind a Bedrock-backed gateway use the Bedrock ID. */
  readonly model = env('LOCALIZER_MODEL') ?? 'claude-haiku-5-5';

  /** Output token limit per comment (thinking included), from `LOCALIZER_MAX_TOKENS`. */
  readonly maxTokens = positiveInt(process.env.LOCALIZER_MAX_TOKENS) ?? 4000;

  /** Effort, from `LOCALIZER_EFFORT`. */
  readonly effort = env('LOCALIZER_EFFORT') ?? 'low';

  /**
   * Send the comments through Claude's Message Batches API (half the price, results within a day) instead of one by
   * one at once, from `LOCALIZER_BATCH_PROCESSING` (`true` or `false`, the default).
   */
  readonly batchProcessing =
    env('LOCALIZER_BATCH_PROCESSING')?.trim().toLowerCase() === 'true';

  /**
   * The instructions, from the file at `LOCALIZER_SYSTEM_PROMPT_FILE` (default: `system-prompt.md` in the app's
   * folder). Read once: the prompt cache only hits when every request sends exactly the same bytes.
   */
  readonly systemPrompt = readFileSync(
    env('LOCALIZER_SYSTEM_PROMPT_FILE') ??
      // dist/modules/claude/config → the app root, where system-prompt.md ships.
      join(__dirname, '..', '..', '..', '..', 'system-prompt.md'),
    'utf8',
  );
}
