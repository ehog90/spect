import type Anthropic from '@anthropic-ai/sdk';
import type {
  CallToolResult,
  GetPromptResult,
} from '@modelcontextprotocol/client';

import { isObject } from '../../../common/utils/json-input';
import type { StoredMessage } from '../../conversations/models/conversation';
import type { ChatCommand } from '../../responses/dto/chat-response.dto';
import { McpError } from '../../mcp/services/spect-mcp-tools.service';

/** Claude messages as the .NET SDK wrote them, so stored histories stay byte-compatible. */

export type ContentBlock = Record<string, unknown>;

export const textBlock = (text: string): ContentBlock => ({
  type: 'text',
  text,
});

export const userMessage = (content: ContentBlock[]): StoredMessage => ({
  role: 'user',
  content,
});

export const assistantMessage = (content: ContentBlock[]): StoredMessage => ({
  role: 'assistant',
  content,
});

/** A tool result; `isError` is written only when it was set, as the .NET chat did. */
export const toolResult = (
  toolUseId: string,
  content: string | ContentBlock[],
  isError?: boolean,
): ContentBlock =>
  isError === undefined
    ? { type: 'tool_result', tool_use_id: toolUseId, content }
    : {
        type: 'tool_result',
        tool_use_id: toolUseId,
        content,
        is_error: isError,
      };

/** Response blocks cannot be sent back as-is; rebuild each as its request counterpart. */
export const toParams = (
  blocks: Anthropic.Beta.BetaContentBlock[],
): ContentBlock[] => {
  const result: ContentBlock[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case 'text':
        result.push({ type: 'text', text: block.text });
        break;
      case 'thinking':
        // The signature must be kept unchanged, or the API rejects the history.
        result.push({
          type: 'thinking',
          thinking: block.thinking,
          signature: block.signature,
        });
        break;
      case 'redacted_thinking':
        result.push({ type: 'redacted_thinking', data: block.data });
        break;
      case 'tool_use':
        result.push({
          type: 'tool_use',
          id: block.id,
          name: block.name,
          input: block.input,
        });
        break;
      case 'fallback':
        result.push({
          type: 'fallback',
          from: { model: block.from.model },
          to: { model: block.to.model },
          trigger: block.trigger,
        });
        break;
      default:
        break;
    }
  }
  return result;
};

/** A copy of a user turn with a 5-minute cache breakpoint on its last block. */
export const withCacheBreakpoint = (content: ContentBlock[]): StoredMessage => {
  const last = content[content.length - 1];
  const marked =
    last.type === 'tool_result' || last.type === 'text'
      ? { ...last, cache_control: { type: 'ephemeral' } }
      : last;
  return userMessage([...content.slice(0, -1), marked]);
};

/** The content of an MCP tool result as Claude tool result blocks (text and images). */
export const toResultContent = (result: CallToolResult): ContentBlock[] => {
  const content: ContentBlock[] = [];
  for (const block of result.content ?? []) {
    if (block.type === 'text') {
      content.push(textBlock(block.text));
    } else if (block.type === 'image') {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          data: block.data,
          media_type: block.mimeType,
        },
      });
    }
  }
  if (content.length === 0) {
    content.push(textBlock('(no content)'));
  }
  return content;
};

/** The first embedded text resource of a prompt (the `spect://users/...` or `spect://forums/...` resource). */
export const embeddedResource = (
  prompt: GetPromptResult,
): { uri: string; text: string } | null => {
  for (const message of prompt.messages) {
    const content = message.content;
    if (
      content.type === 'resource' &&
      'text' in content.resource &&
      typeof content.resource.text === 'string'
    ) {
      return { uri: content.resource.uri, text: content.resource.text };
    }
  }
  return null;
};

/** The text of an MCP prompt, as Claude's message for a slash command other than `/user`. */
export const promptText = (prompt: GetPromptResult): string =>
  prompt.messages
    .map((message) => {
      const content = message.content;
      if (content.type === 'text') {
        return content.text;
      }
      if (
        content.type === 'resource' &&
        'text' in content.resource &&
        typeof content.resource.text === 'string'
      ) {
        return `[${content.resource.uri}]\n${content.resource.text}`;
      }
      return null;
    })
    .filter((part): part is string => part !== null)
    .join('\n\n');

const parseObject = (json: string): Record<string, unknown> | null => {
  try {
    const root: unknown = JSON.parse(json);
    return isObject(root) ? root : null;
  } catch {
    return null;
  }
};

/** The naming rule of the chat: `main (disqusName)`, without repeating the same name. */
export const formatName = (
  main: string | null,
  disqusName: string | null,
  userId: string,
): string => {
  const disqus =
    disqusName && disqusName.trim().length > 0 ? disqusName.trim() : null;
  const first = main && main.trim().length > 0 ? main.trim() : null;
  return first === null
    ? (disqus ?? userId)
    : disqus === null || first === disqus
      ? first
      : `${first} (${disqus})`;
};

/** The user of a `spect://users/{userId}` resource (the MCP `UserDetails` JSON). */
export const readPickedUser = (
  json: string,
): { userId: string; name: string } | null => {
  const root = parseObject(json);
  if (!root) {
    return null;
  }
  const get = (name: string): string | null =>
    typeof root[name] === 'string' ? root[name] : null;
  const userId = get('userId');
  if (!userId) {
    return null;
  }
  const otherName = Array.isArray(root.otherNames)
    ? (root.otherNames.find(
        (n): n is string => typeof n === 'string' && n.trim().length > 0,
      ) ?? null)
    : null;
  return {
    userId,
    name: formatName(get('customName') ?? otherName, get('disqusName'), userId),
  };
};

/** The forum of a `spect://forums/{forumId}` resource (the MCP `WatchedForumDto` JSON). */
export const readPickedForum = (
  json: string,
): { forumId: string; name: string; deactivated: boolean } | null => {
  const root = parseObject(json);
  if (!root) {
    return null;
  }
  const get = (name: string): string | null => {
    const value = root[name];
    return typeof value === 'string' && value.trim().length > 0
      ? value.trim()
      : null;
  };
  const forumId = get('disqusId');
  return forumId === null
    ? null
    : {
        forumId,
        name: get('name') ?? forumId,
        deactivated: root.deactivated === true,
      };
};

export const USER_PROMPT = 'user';
export const FORUM_PROMPT = 'forum';
export const LAST_ACTIVE_USERS_PROMPT = 'last_active_users';
export const LAST_ACTIVE_THREADS_PROMPT = 'last_active_threads';

/**
 * The activity command of a request: its `command`, or, when none was sent, a message that is only
 * `/last_active_users` or `/last_active_threads` (then without arguments). Null for anything else.
 */
export const activityCommand = (
  message: string,
  command: ChatCommand | null,
): ChatCommand | null => {
  if (command) {
    return command.prompt === LAST_ACTIVE_USERS_PROMPT ||
      command.prompt === LAST_ACTIVE_THREADS_PROMPT
      ? command
      : null;
  }
  const typed = message.trim();
  const name = typed.slice(1);
  return typed.startsWith('/') &&
    (name === LAST_ACTIVE_USERS_PROMPT || name === LAST_ACTIVE_THREADS_PROMPT)
    ? { prompt: name, arguments: null }
    : null;
};

export const stringArgument = (
  command: ChatCommand,
  name: string,
): string | null => {
  const value = command.arguments?.[name];
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
};

/** `int.TryParse` with the invariant culture: optional sign and digits, surrounding white space allowed. */
export const intArgument = (
  command: ChatCommand,
  name: string,
  defaultValue: number,
): number => {
  const value = stringArgument(command, name);
  if (value === null) {
    return defaultValue;
  }
  if (/^[+-]?\d+$/.test(value)) {
    const number = Number.parseInt(value, 10);
    if (number >= -2_147_483_648 && number <= 2_147_483_647) {
      return number;
    }
  }
  throw new McpError(`${name} must be a whole number, got '${value}'.`);
};
