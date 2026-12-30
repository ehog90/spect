import type Anthropic from '@anthropic-ai/sdk';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { LocalizerOptions } from '../../claude/config/localizer-options';
import { ANTHROPIC } from '../../claude/providers/anthropic.provider';
import { type ExtractedPlace, parsePlaces } from '../utils/places';

const REQUEST_TIMEOUT_MS = 60_000;

/** Finds the places named in a comment with a small Claude call. */
@Injectable()
export class PlaceExtractor {
  private readonly logger = new Logger(PlaceExtractor.name);
  private readonly system: Anthropic.Beta.BetaTextBlockParam[];
  private uncachedWarned = false;

  constructor(
    @Inject(ANTHROPIC) private readonly anthropic: Anthropic,
    private readonly options: LocalizerOptions,
  ) {
    // The breakpoint is on the instructions, the last part every request shares; the comment comes after it. One
    // hour, because in quiet hours more than five minutes pass between two comments, and batches take longer too.
    this.system = [
      {
        type: 'text',
        text: options.systemPrompt,
        cache_control: { type: 'ephemeral', ttl: '1h' },
      },
    ];
  }

  /** The Claude request for a comment, the same for a direct call and in a batch. */
  request(
    text: string,
  ): Anthropic.Beta.Messages.MessageCreateParamsNonStreaming {
    return {
      model: this.options.model,
      max_tokens: this.options.maxTokens,
      system: this.system,
      messages: [{ role: 'user', content: text }],
      output_config: {
        effort: this.options
          .effort as Anthropic.Beta.BetaOutputConfig['effort'],
      },
    };
  }

  /**
   * Writes the instructions into the prompt cache (or refreshes them there) without generating anything. Requests of a
   * batch run concurrently and would each write the cache themselves; it cannot be warmed from inside a batch. A
   * failure only costs money, so it is logged and not thrown.
   */
  async warmCache(): Promise<void> {
    try {
      await this.anthropic.beta.messages.create(
        { ...this.request('.'), max_tokens: 0 },
        { timeout: REQUEST_TIMEOUT_MS },
      );
    } catch (error) {
      this.logger.warn(
        `⚠️ Could not warm the prompt cache: ${(error as Error).message}`,
      );
    }
  }

  /** Calls Claude at once. Throws when it is unreachable or its answer is not readable. */
  async extract(text: string): Promise<ExtractedPlace[]> {
    const message = await this.anthropic.beta.messages.create(
      this.request(text),
      { timeout: REQUEST_TIMEOUT_MS },
    );
    this.logUsage([message.usage]);
    return this.read(message);
  }

  /** The places in Claude's answer, empty when the comment has none. Throws when the answer is not readable. */
  read(message: Anthropic.Beta.BetaMessage): ExtractedPlace[] {
    if (message.stop_reason === 'refusal') {
      this.logger.warn('Claude refused a comment; stored without places');
      return [];
    }
    const answer = message.content
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join('');
    const places = parsePlaces(answer);
    if (places === null) {
      throw new Error(
        `Claude did not answer with the places JSON (stop reason ${message.stop_reason})`,
      );
    }
    return places;
  }

  logUsage(usages: Anthropic.Beta.BetaUsage[]): void {
    const sum = (pick: (usage: Anthropic.Beta.BetaUsage) => number | null) =>
      usages.reduce((total, usage) => total + (pick(usage) ?? 0), 0);
    const read = sum((usage) => usage.cache_read_input_tokens);
    const written = sum((usage) => usage.cache_creation_input_tokens);
    this.logger.log(
      `🧮 ${usages.length} comment(s), tokens: ${read} from cache, ${written} written to cache, ` +
        `${sum((usage) => usage.input_tokens)} uncached, ${sum((usage) => usage.output_tokens)} output`,
    );
    // The API does not report a prompt that is too short to cache; both counters just stay 0.
    if (
      usages.length > 0 &&
      read === 0 &&
      written === 0 &&
      !this.uncachedWarned
    ) {
      this.uncachedWarned = true;
      this.logger.warn(
        `⚠️ The system prompt is not cached: it is probably below the minimum length of ${this.options.model}`,
      );
    }
  }
}
