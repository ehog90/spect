import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  type CallToolResult,
  Client,
  type GetPromptResult,
  type Prompt,
  ProtocolError,
  SdkError,
  SdkErrorCode,
  StreamableHTTPClientTransport,
  type Tool,
} from '@modelcontextprotocol/client';
import type Anthropic from '@anthropic-ai/sdk';

import { escapeDataString } from '../../../common/utils/dotnet-json';
import { isObject } from '../../../common/utils/json-input';

/**
 * An MCP failure the client can be told about: the server answered a request with an error (an unknown prompt, a bad
 * argument), or a command argument was invalid. The .NET `McpException`; a remote error has its message prefix.
 */
export class McpError extends Error {}

/** The MCP server (or another backend) could not be reached: the .NET `HttpRequestException`. */
export class BackendUnreachableError extends Error {}

/** Requests to the MCP server time out after 100 s, the .NET `HttpClient` default. */
const REQUEST_TIMEOUT_MS = 100_000;
const TOOL_LIST_MAX_AGE_MS = 60_000;

/** A user offered for an `@` mention: the MCP resource URI and what the menu shows. */
export type UserMention = {
  uri: string;
  userId: string;
  name: string;
  disqusName: string | null;
  username: string | null;
  label: string | null;
};

/** A forum offered for an `@` mention of the `/forum` command. */
export type ForumMention = { uri: string; forumId: string; name: string };

const stringOf = (element: unknown, name: string): string | null =>
  isObject(element) && typeof element[name] === 'string' ? element[name] : null;

export const readUserMention = (user: unknown): UserMention | null => {
  const userId = stringOf(user, 'userId');
  if (!userId) {
    return null;
  }
  const names = isObject(user) ? user.lastKnownNames : undefined;
  const username = Array.isArray(names)
    ? (names
        .map((n) => stringOf(n, 'userName'))
        .find((n) => n !== null && n.trim().length > 0) ?? null)
    : null;
  const disqusName = stringOf(user, 'disqusName');
  return {
    uri: 'spect://users/' + escapeDataString(userId),
    userId,
    name: stringOf(user, 'displayName') ?? disqusName ?? username ?? userId,
    disqusName,
    username,
    label: stringOf(user, 'label'),
  };
};

export const readForumMention = (forum: unknown): ForumMention | null => {
  const get = (name: string): string | null => {
    const value = stringOf(forum, name);
    return value !== null && value.trim().length > 0 ? value.trim() : null;
  };
  const forumId = get('disqusId');
  return forumId === null
    ? null
    : {
        uri: 'spect://forums/' + escapeDataString(forumId),
        forumId,
        name: get('name') ?? forumId,
      };
};

/** The first text block of a result, or undefined. */
export const firstText = (
  content: CallToolResult['content'] | undefined,
): string | undefined => content?.find((block) => block.type === 'text')?.text;

/** The JSON of a result: its structured content, else the parsed text of the first text block (`[]` without one). */
export const resultJson = (result: CallToolResult): unknown =>
  result.structuredContent !== undefined
    ? result.structuredContent
    : JSON.parse(firstText(result.content) ?? '[]');

/** True for errors of the connection rather than of the server's answer. */
const isTransportError = (error: unknown): boolean => {
  if (error instanceof ProtocolError) {
    return false;
  }
  if (error instanceof SdkError) {
    return (
      error.code !== SdkErrorCode.InvalidResult &&
      error.code !== SdkErrorCode.CapabilityNotSupported
    );
  }
  return (
    error instanceof TypeError ||
    (error instanceof Error &&
      'code' in error &&
      typeof error.code === 'string')
  );
};

/**
 * Connection to the SpectBackend.Mcp server. Claude cannot reach that server itself (it runs on the internal network),
 * so this service lists its tools as Claude client tools and runs Claude's tool calls against it.
 */
@Injectable()
export class SpectMcpTools implements OnModuleDestroy {
  private readonly logger = new Logger(SpectMcpTools.name);
  private client: Client | null = null;
  private connecting: Promise<Client> | null = null;
  private definitions: { name: string; definition: Anthropic.Beta.BetaTool }[] =
    [];
  private instructions: string | undefined;
  private listedAt = 0;

  /** MCP server endpoint, from `MCP_URL` (default `http://localhost:5030/mcp`). */
  private get endpoint(): URL {
    return new URL(process.env.MCP_URL ?? 'http://localhost:5030/mcp');
  }

  /**
   * Connects on first use and returns the tool definitions and the server's instructions.
   * @param exclude Names of MCP tools Claude must not get, because the client does that work itself.
   */
  async getTools(
    exclude: ReadonlySet<string>,
    signal?: AbortSignal,
  ): Promise<{
    tools: Anthropic.Beta.BetaTool[];
    instructions: string | undefined;
  }> {
    const client = await this.ensureConnected();
    if (Date.now() - this.listedAt > TOOL_LIST_MAX_AGE_MS) {
      // The MCP server can be redeployed with new tools while this connection lives on (the transport is
      // stateless), so the list is refreshed instead of kept from the first connection.
      try {
        await this.listTools(client, signal);
      } catch (error) {
        if (
          signal?.aborted ||
          !(isTransportError(error) || error instanceof ProtocolError)
        ) {
          throw error;
        }
        this.logger.warn(
          `Could not refresh the MCP tool list, using the previous one: ${message(error)}`,
        );
      }
    }
    return {
      tools: this.definitions
        .filter((tool) => !exclude.has(tool.name))
        .map((tool) => tool.definition),
      instructions: this.instructions,
    };
  }

  /** Runs a tool on the MCP server. A failed call is returned as a result with `isError` set. */
  async call(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<CallToolResult> {
    const client = await this.ensureConnected();
    try {
      return await client.callTool(
        { name, arguments: input },
        { signal, timeout: REQUEST_TIMEOUT_MS },
      );
    } catch (error) {
      if (error instanceof ProtocolError) {
        return {
          isError: true,
          content: [{ type: 'text', text: remoteMessage(error) }],
        };
      }
      if (!signal?.aborted && isTransportError(error)) {
        // The server may have restarted; reconnect on the next call.
        this.logger.warn(
          `MCP call ${name} failed, reconnecting on next use: ${message(error)}`,
        );
        await this.reset();
        throw new BackendUnreachableError(message(error), { cause: error });
      }
      throw error;
    }
  }

  /** The prompts of the MCP server (name, title, description, arguments), for the chat's slash commands. */
  async listPrompts(signal?: AbortSignal): Promise<Prompt[]> {
    const client = await this.ensureConnected();
    return this.run(
      async () => {
        const prompts: Prompt[] = [];
        let cursor: string | undefined;
        do {
          const page = await client.listPrompts(
            cursor ? { cursor } : undefined,
            { signal, timeout: REQUEST_TIMEOUT_MS },
          );
          prompts.push(...page.prompts);
          cursor = page.nextCursor;
        } while (cursor);
        return prompts;
      },
      'prompts/list',
      signal,
    );
  }

  /** Gets a prompt of the MCP server with its arguments. An unknown prompt or bad argument throws {@link McpError}. */
  async getPrompt(
    name: string,
    args: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<GetPromptResult> {
    const client = await this.ensureConnected();
    return this.run(
      () =>
        client.getPrompt(
          { name, arguments: args },
          { signal, timeout: REQUEST_TIMEOUT_MS },
        ),
      'prompts/get ' + name,
      signal,
    );
  }

  /**
   * Users matching a typed name, as `spect://users/{userId}` resources, for the `@` mention of the `/user` command.
   * Runs the MCP tool `search_users`, which also matches custom and other names.
   */
  async searchUserMentions(
    query: string,
    limit: number,
    signal?: AbortSignal,
  ): Promise<UserMention[]> {
    const result = await this.call(
      'search_users',
      { keyword: query, limit },
      signal,
    );
    return listResult(result, 'search_users')
      .map(readUserMention)
      .filter((mention): mention is UserMention => mention !== null);
  }

  /**
   * Active forums whose name or ID contains the typed text (all active forums for an empty text), as
   * `spect://forums/{forumId}` resources, for the `@` mention of the `/forum` command.
   */
  async searchForumMentions(
    query: string | null,
    limit: number,
    signal?: AbortSignal,
  ): Promise<ForumMention[]> {
    const args: Record<string, unknown> = {};
    if (query && query.trim().length > 0) {
      args.name = query.trim();
    }
    const json = listResult(
      await this.call('search_forums', args, signal),
      'search_forums',
    );
    return json
      .map(readForumMention)
      .filter((mention): mention is ForumMention => mention !== null)
      .slice(0, limit);
  }

  async onModuleDestroy(): Promise<void> {
    await this.reset();
  }

  // Like call: a dropped connection is reset so the next use reconnects; a server error becomes an McpError.
  private async run<T>(
    request: () => Promise<T>,
    what: string,
    signal?: AbortSignal,
  ): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (error instanceof ProtocolError) {
        throw new McpError(remoteMessage(error), { cause: error });
      }
      if (!signal?.aborted && isTransportError(error)) {
        this.logger.warn(
          `MCP ${what} failed, reconnecting on next use: ${message(error)}`,
        );
        await this.reset();
        throw new BackendUnreachableError(message(error), { cause: error });
      }
      throw error;
    }
  }

  private async listTools(client: Client, signal?: AbortSignal): Promise<void> {
    const tools: Tool[] = [];
    let cursor: string | undefined;
    do {
      const page = await client.listTools(cursor ? { cursor } : undefined, {
        signal,
        timeout: REQUEST_TIMEOUT_MS,
      });
      tools.push(...page.tools);
      cursor = page.nextCursor;
    } while (cursor);
    this.definitions = tools.map((tool) => ({
      name: tool.name,
      definition: toDefinition(tool),
    }));
    this.listedAt = Date.now();
  }

  private ensureConnected(): Promise<Client> {
    if (this.client) {
      return Promise.resolve(this.client);
    }
    this.connecting ??= this.connect().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private async connect(): Promise<Client> {
    const endpoint = this.endpoint;
    const client = new Client(
      { name: 'spect-chat', version: '1.0.0' },
      {
        // The .NET client does not check structured results against the tools' output schemas; neither does this.
        jsonSchemaValidator: {
          getValidator: () => (input: unknown) => ({
            valid: true,
            data: input as never,
            errorMessage: undefined,
          }),
        },
      },
    );
    try {
      await client.connect(new StreamableHTTPClientTransport(endpoint), {
        timeout: REQUEST_TIMEOUT_MS,
      });
      await this.listTools(client);
    } catch (error) {
      await client.close().catch(() => undefined);
      if (isTransportError(error)) {
        throw new BackendUnreachableError(message(error), { cause: error });
      }
      if (error instanceof ProtocolError) {
        throw new McpError(remoteMessage(error), { cause: error });
      }
      throw error;
    }
    this.instructions = client.getInstructions();
    this.client = client;
    this.logger.log(
      `Connected to MCP server ${endpoint.href} with ${this.definitions.length} tools`,
    );
    return client;
  }

  private async reset(): Promise<void> {
    const client = this.client;
    this.client = null;
    if (client) {
      await client.close().catch(() => undefined);
    }
  }
}

/** A tool of the MCP server as a Claude client tool; the server's JSON schema is passed through unchanged. */
const toDefinition = (tool: Tool): Anthropic.Beta.BetaTool => ({
  name: tool.name,
  description: tool.description ?? tool.title ?? tool.name,
  input_schema: tool.inputSchema as Anthropic.Beta.BetaTool.InputSchema,
});

/** The message of a JSON-RPC error the server sent, as the .NET client words it. */
const remoteMessage = (error: ProtocolError): string =>
  `Request failed (remote): ${error.message}`;

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The array of a tool result that returns a list; throws when the tool failed. */
const listResult = (result: CallToolResult, tool: string): unknown[] => {
  if (result.isError === true) {
    throw new McpError(firstText(result.content) ?? tool + ' failed.');
  }
  // A list result is wrapped as { "result": [...] } in the structured content; the text holds the plain array.
  let json = resultJson(result);
  if (isObject(json) && Object.hasOwn(json, 'result')) {
    json = json.result;
  }
  return Array.isArray(json) ? json : [];
};
