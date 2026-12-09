import { Injectable } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const env = (name: string): string | undefined => {
  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
};

/**
 * Chat settings, from environment variables. The Anthropic connection itself is configured by the SDK's own
 * variables: `ANTHROPIC_BASE_URL` (for example a Bifrost gateway) and `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN`
 * (the API key wins when both are set).
 */
@Injectable()
export class ChatOptions {
  /**
   * Model ID, from `CHAT_MODEL`. Defaults to `claude-haiku-5-5` (Claude API); behind a Bedrock-backed gateway such as
   * Bifrost use the Bedrock ID, for example `us.anthropic.claude-haiku-5-5`.
   */
  readonly model = env('CHAT_MODEL') ?? 'claude-haiku-5-5';

  /** Model that extracts the places from comments for `locate_places`, from `CHAT_PLACE_MODEL`. Defaults to {@link model}. */
  readonly placeModel = env('CHAT_PLACE_MODEL') ?? this.model;

  /** Output token limit of one model call (thinking included), from `CHAT_MAX_TOKENS`. Default 64000. */
  readonly maxTokens = positiveInt(process.env.CHAT_MAX_TOKENS) ?? 64000;

  /** Effort (`low`, `medium`, `high`, `xhigh`, `max`), from `CHAT_EFFORT`. Default `medium`. */
  readonly effort = env('CHAT_EFFORT') ?? 'medium';

  /**
   * Chat instructions, from `CHAT_SYSTEM_PROMPT` (text) or else the file at `CHAT_SYSTEM_PROMPT_FILE` (default:
   * `system-prompt.md` in the app's folder, next to `dist`). The MCP server's tool instructions are always appended.
   */
  readonly systemPrompt =
    env('CHAT_SYSTEM_PROMPT') ??
    readFileSync(
      env('CHAT_SYSTEM_PROMPT_FILE') ??
        // dist/modules/claude/config → the app root, where system-prompt.md ships.
        join(__dirname, '..', '..', '..', '..', 'system-prompt.md'),
      'utf8',
    );

  /**
   * Use the API's server-side refusal fallback, from `CHAT_SERVER_FALLBACK` (default `true`). Always off for Claude
   * Haiku models: they have no server-side fallback (a fallback model list is rejected with a 400).
   */
  get serverFallback(): boolean {
    return (
      this.serverFallbackSetting && !this.model.toLowerCase().includes('haiku')
    );
  }

  // Like bool.TryParse: only true/false (any case, surrounding whitespace allowed) are read; anything else is true.
  private readonly serverFallbackSetting =
    parseBool(process.env.CHAT_SERVER_FALLBACK) ?? true;
}

const positiveInt = (value: string | undefined): number | undefined => {
  if (value === undefined || !/^\s*[+-]?\d+\s*$/.test(value)) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  return parsed > 0 && parsed <= 2_147_483_647 ? parsed : undefined;
};

const parseBool = (value: string | undefined): boolean | undefined => {
  const text = value?.trim().toLowerCase();
  return text === 'true' ? true : text === 'false' ? false : undefined;
};
