import Anthropic from '@anthropic-ai/sdk';
import type { Provider } from '@nestjs/common';

/** Injection token of the Anthropic client. */
export const ANTHROPIC = Symbol('ANTHROPIC');

/**
 * The Anthropic client, configured from the SDK's own variables: `ANTHROPIC_BASE_URL` (for example a Bifrost gateway)
 * and `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN`. When both credentials are set, only the API key is sent, as the
 * .NET SDK does.
 */
export const anthropicProvider: Provider = {
  provide: ANTHROPIC,
  useFactory: () => {
    const apiKey = process.env.ANTHROPIC_API_KEY || null;
    return new Anthropic({
      apiKey,
      authToken: apiKey ? null : process.env.ANTHROPIC_AUTH_TOKEN || null,
      baseURL: process.env.ANTHROPIC_BASE_URL || undefined,
    });
  },
};
