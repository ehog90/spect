import Anthropic from '@anthropic-ai/sdk';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { ANTHROPIC } from '../../claude/providers/anthropic.provider';
import { ChatOptions } from '../../claude/config/chat-options';

const MAX_LENGTH = 120;

const INSTRUCTIONS =
  "Summarise what the conversation is about (the user's first message and the answer to it) in at most 8 words, in the language of their message, as a title for a " +
  'list of conversations. Write the title only: no quotes, no full stop at the end, no answer to the question.';

const trimChars = (
  text: string,
  chars: string,
  start: boolean,
  end: boolean,
): string => {
  let from = 0;
  let to = text.length;
  while (start && from < to && chars.includes(text[from])) {
    from++;
  }
  while (end && to > from && chars.includes(text[to - 1])) {
    to--;
  }
  return text.slice(from, to);
};

/** The first line of the text without quotes and a closing full stop, at most 120 characters; null when empty. */
export const cleanSummary = (text: string): string | null => {
  const firstLine = text.trim().split('\n', 1)[0];
  const line = trimChars(
    trimChars(firstLine.trim(), '"\'„”“', true, true),
    '.',
    false,
    true,
  ).trim();
  if (line.length === 0) {
    return null;
  }
  return line.length <= MAX_LENGTH
    ? line
    : line.slice(0, MAX_LENGTH - 1).trimEnd() + '…';
};

/**
 * Writes the short summary a conversation is listed under, from its first prompt and the answer to it (the prompt
 * alone can be misleading). It is one small call with the chat model at low effort, run after the first answer.
 */
@Injectable()
export class ConversationSummarizer {
  private readonly logger = new Logger(ConversationSummarizer.name);

  constructor(
    @Inject(ANTHROPIC) private readonly anthropic: Anthropic,
    private readonly options: ChatOptions,
  ) {}

  /** The summary; the start of the message when the call fails or returns nothing. */
  async summarize(
    firstMessage: string,
    answer: string,
    signal?: AbortSignal,
  ): Promise<string> {
    try {
      const message = await this.anthropic.beta.messages.create(
        {
          model: this.options.model,
          // Room for the (adaptive) thinking as well; low effort keeps it short.
          max_tokens: 2000,
          system: INSTRUCTIONS,
          messages: [
            {
              role: 'user',
              content: `User:\n${firstMessage}\n\nAnswer:\n${answer.length <= 2000 ? answer : answer.slice(0, 2000)}`,
            },
          ],
          output_config: { effort: 'low' },
        },
        { signal },
      );
      const text = message.content
        .map((block) => (block.type === 'text' ? block.text : ''))
        .join('');
      const summary = cleanSummary(text);
      if (message.stop_reason !== 'refusal' && summary) {
        return summary;
      }
    } catch (error) {
      if (signal?.aborted || error instanceof Anthropic.APIUserAbortError) {
        throw error;
      }
      this.logger.warn(
        `Could not summarise the conversation: ${(error as Error).message}`,
      );
    }
    return cleanSummary(firstMessage) ?? '';
  }
}
