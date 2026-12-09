import {
  Controller,
  Delete,
  Get,
  Logger,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { dotnetJson } from '../../../common/utils/dotnet-json';
import { isObject } from '../../../common/utils/json-input';
import {
  ConversationRepositoryService,
  conversationSummaryDto,
  conversationTurnDto,
} from '../../conversations/services/conversation-repository.service';
import { ConversationStore } from '../../conversations/services/conversation-store.service';
import { ChatService, type ChatRequest } from '../services/chat.service';
import { errorMessage, InvalidEditError } from '../utils/errors';
import {
  McpError,
  SpectMcpTools,
} from '../../mcp/services/spect-mcp-tools.service';
import {
  ChatEvents,
  type ChatCommand,
} from '../../responses/dto/chat-response.dto';

/** A request the .NET model binding rejects: 400 with an empty body. */
class BadRequest extends Error {}

/** Writes JSON as the .NET chat did (System.Text.Json, camelCase, its escaping). */
export const sendJson = (
  res: Response,
  status: number,
  value: unknown,
): void => {
  res.status(status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(dotnetJson(value));
};

const sendEmpty = (res: Response, status: number): void => {
  res.status(status).end();
};

/** One server-sent event frame. */
export const sseFrame = (eventName: string, payload: unknown): string =>
  `event: ${eventName}\ndata: ${dotnetJson(payload)}\n\n`;

/** A query value bound to `int?`: absent or empty is null, anything but a whole Int32 is a bad request. */
const queryInt = (value: unknown): number | null => {
  if (value === undefined || value === '') {
    return null;
  }
  const text = Array.isArray(value) ? value[0] : value;
  if (typeof text !== 'string' || !/^\s*[+-]?\d+\s*$/.test(text)) {
    throw new BadRequest();
  }
  const number = Number.parseInt(text, 10);
  if (number < -2_147_483_648 || number > 2_147_483_647) {
    throw new BadRequest();
  }
  return number;
};

const queryString = (value: unknown): string | null => {
  const text = Array.isArray(value) ? value.join(',') : value;
  return typeof text === 'string' ? text : null;
};

const DATE_TIME =
  /^\s*\d{4}-\d{1,2}-\d{1,2}([T ]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?)?\s*(Z|[+-]\d{2}(:?\d{2})?)?\s*$/i;

/** A query value bound to `DateTimeOffset?` (ISO 8601; without an offset it is local time, as in .NET). */
const queryDate = (value: unknown): Date | null => {
  const text = queryString(value);
  if (text === null || text === '') {
    return null;
  }
  if (!DATE_TIME.test(text)) {
    throw new BadRequest();
  }
  const date = new Date(text.trim().replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) {
    throw new BadRequest();
  }
  return date;
};

/** A property of a request body; names match case-insensitively, as with the web defaults of System.Text.Json. */
const bodyProperty = (body: Record<string, unknown>, name: string): unknown => {
  let found: unknown = undefined;
  for (const [key, value] of Object.entries(body)) {
    if (key.toLowerCase() === name.toLowerCase()) {
      found = value;
    }
  }
  return found;
};

const nullableString = (value: unknown): string | null => {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new BadRequest();
  }
  return value;
};

/** The body of `POST /api/chat`, bound like the .NET `ChatRequest` record: a value of the wrong type is a 400. */
export const readChatRequest = (
  raw: string,
): Omit<ChatRequest, 'message'> & { message: string | null } => {
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new BadRequest();
  }
  if (!isObject(body)) {
    throw new BadRequest();
  }
  const editTurnIndex = bodyProperty(body, 'editTurnIndex');
  if (
    editTurnIndex !== undefined &&
    editTurnIndex !== null &&
    !(
      typeof editTurnIndex === 'number' &&
      Number.isInteger(editTurnIndex) &&
      Math.abs(editTurnIndex) <= 2_147_483_647
    )
  ) {
    throw new BadRequest();
  }
  const commandValue = bodyProperty(body, 'command');
  let command: ChatCommand | null = null;
  if (commandValue !== undefined && commandValue !== null) {
    if (!isObject(commandValue)) {
      throw new BadRequest();
    }
    const args = bodyProperty(commandValue, 'arguments');
    if (args !== undefined && args !== null && !isObject(args)) {
      throw new BadRequest();
    }
    const argumentsMap: Record<string, string> | null = args ? {} : null;
    for (const [key, value] of Object.entries(args ?? {})) {
      argumentsMap![key] = nullableString(value) as string;
    }
    command = {
      prompt: nullableString(bodyProperty(commandValue, 'prompt')) as string,
      arguments: argumentsMap,
    };
  }
  return {
    conversationId: nullableString(bodyProperty(body, 'conversationId')),
    message: nullableString(bodyProperty(body, 'message')),
    command,
    editTurnIndex: (editTurnIndex as number | null | undefined) ?? null,
  };
};

const readBody = (req: Request): Promise<string> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

/** An abort signal that fires when the client goes away before the response is complete. */
const requestAborted = (res: Response): AbortSignal => {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) {
      controller.abort();
    }
  });
  return controller.signal;
};

@Controller()
export class ChatController {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly chat: ChatService,
    private readonly repository: ConversationRepositoryService,
    private readonly store: ConversationStore,
    private readonly mcp: SpectMcpTools,
  ) {}

  /**
   * Streams the answer as server-sent events (conversation, text, tool, then done or error) when the client accepts
   * text/event-stream; otherwise waits and returns the chat response as JSON.
   */
  @Post('api/chat')
  async postChat(@Req() req: Request, @Res() res: Response): Promise<void> {
    const signal = requestAborted(res);
    const contentType = req.headers['content-type'] ?? '';
    if (!/^application\/([\w.+-]+\+)?json\b/i.test(contentType)) {
      return sendEmpty(res, 415);
    }
    let request: ReturnType<typeof readChatRequest>;
    try {
      request = readChatRequest(await readBody(req));
    } catch (error) {
      if (error instanceof BadRequest) {
        return sendEmpty(res, 400);
      }
      throw error;
    }
    if (request.message === null || request.message.trim().length === 0) {
      return sendJson(res, 400, { error: 'message must not be empty.' });
    }
    const chatRequest = request as ChatRequest;

    const accept = req.headers.accept ?? '';
    const streaming = accept.toLowerCase().includes('text/event-stream');
    if (!streaming) {
      try {
        sendJson(
          res,
          200,
          await this.chat.runTurn(chatRequest, () => Promise.resolve(), signal),
        );
      } catch (error) {
        if (error instanceof InvalidEditError) {
          return sendJson(res, 400, { error: error.message });
        }
        const message = errorMessage(error, signal);
        if (message === null) {
          return this.unexpected(res, error, signal);
        }
        this.logger.error(
          `Chat turn failed: ${message}`,
          (error as Error).stack,
        );
        sendJson(res, 502, { error: message });
      }
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    // Tool calls run in parallel, so the writes are serialised.
    let writes: Promise<void> = Promise.resolve();
    const emit = (eventName: string, payload: object): Promise<void> => {
      const write = writes.then(() => {
        signal.throwIfAborted();
        res.write(sseFrame(eventName, payload));
      });
      writes = write.catch(() => undefined);
      return write;
    };

    try {
      const response = await this.chat.runTurn(chatRequest, emit, signal);
      await emit(ChatEvents.done, response);
    } catch (error) {
      const message = errorMessage(error, signal);
      if (message === null) {
        return this.unexpected(res, error, signal);
      }
      this.logger.error(`Chat turn failed: ${message}`, (error as Error).stack);
      try {
        await emit(ChatEvents.error, { message });
      } catch {
        return;
      }
    }
    res.end();
  }

  /** Stored conversations, most recently used first. Page with before = the lastUsedAt of the last one shown. */
  @Get('api/chat/conversations')
  async listConversations(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    let limit: number | null;
    let before: Date | null;
    try {
      limit = queryInt(req.query.limit);
      before = queryDate(req.query.before);
    } catch {
      return sendEmpty(res, 400);
    }
    const conversations = await this.repository.list(
      Math.min(Math.max(limit ?? 50, 1), 200),
      before,
    );
    sendJson(res, 200, conversations.map(conversationSummaryDto));
  }

  /** One conversation with its turns: each question and the chat response it got, to show the conversation again. */
  @Get('api/chat/conversations/:conversationId')
  async getConversation(
    @Param('conversationId') conversationId: string,
    @Res() res: Response,
  ): Promise<void> {
    const conversation = await this.repository.get(conversationId);
    if (!conversation) {
      return sendEmpty(res, 404);
    }
    const turns = await this.repository.getTurns(conversationId);
    sendJson(res, 200, {
      conversation: conversationSummaryDto(conversation),
      turns: turns.map(conversationTurnDto),
    });
  }

  @Delete('api/chat/conversations/:conversationId')
  deleteConversation(
    @Param('conversationId') conversationId: string,
    @Res() res: Response,
  ): Promise<void> {
    return this.delete(conversationId, res);
  }

  /** The original route, kept for existing clients. */
  @Delete('api/chat/:conversationId')
  deleteConversationLegacy(
    @Param('conversationId') conversationId: string,
    @Res() res: Response,
  ): Promise<void> {
    return this.delete(conversationId, res);
  }

  /** Slash commands: the prompts of the MCP server (for example /user), for the UI's "/" menu. */
  @Get('api/chat/prompts')
  async prompts(@Res() res: Response): Promise<void> {
    const prompts = await this.mcp.listPrompts();
    sendJson(
      res,
      200,
      prompts.map((prompt) => ({
        name: prompt.name,
        title: prompt.title ?? null,
        description: prompt.description ?? null,
        arguments: (prompt.arguments ?? []).map((argument) => ({
          name: argument.name,
          description: argument.description ?? null,
          required: argument.required ?? false,
        })),
      })),
    );
  }

  /** "@" mentions of the /user command: users matching the typed name, as spect://users/{userId} resources. */
  @Get('api/chat/mentions/users')
  async userMentions(@Req() req: Request, @Res() res: Response): Promise<void> {
    let limit: number | null;
    try {
      limit = queryInt(req.query.limit);
    } catch {
      return sendEmpty(res, 400);
    }
    const q = queryString(req.query.q);
    if (!q || q.trim().length === 0) {
      return sendJson(res, 200, []);
    }
    try {
      sendJson(
        res,
        200,
        await this.mcp.searchUserMentions(
          q.trim(),
          Math.min(Math.max(limit ?? 10, 1), 50),
        ),
      );
    } catch (error) {
      if (!(error instanceof McpError)) {
        throw error;
      }
      sendJson(res, 502, { error: error.message });
    }
  }

  /**
   * "@" mentions of the /forum command: active forums matching the typed name (all of them for an empty text), as
   * spect://forums/{forumId} resources.
   */
  @Get('api/chat/mentions/forums')
  async forumMentions(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    let limit: number | null;
    try {
      limit = queryInt(req.query.limit);
    } catch {
      return sendEmpty(res, 400);
    }
    try {
      const q = queryString(req.query.q);
      sendJson(
        res,
        200,
        await this.mcp.searchForumMentions(
          q,
          Math.min(Math.max(limit ?? 20, 1), 50),
        ),
      );
    } catch (error) {
      if (!(error instanceof McpError)) {
        throw error;
      }
      sendJson(res, 502, { error: error.message });
    }
  }

  @Get('health/ready')
  ready(@Res() res: Response): void {
    sendJson(res, 200, 'ready');
  }

  private async delete(conversationId: string, res: Response): Promise<void> {
    sendEmpty(res, (await this.store.remove(conversationId)) ? 204 : 404);
  }

  /** An error with no message for the client: logged, then a 500 (or the stream is cut, as Kestrel does). */
  private unexpected(res: Response, error: unknown, signal: AbortSignal): void {
    if (signal.aborted) {
      res.destroy();
      return;
    }
    this.logger.error(
      'Chat turn failed unexpectedly',
      error instanceof Error ? error.stack : String(error),
    );
    if (res.headersSent) {
      res.destroy();
    } else {
      res.removeHeader('Content-Type');
      res.removeHeader('Cache-Control');
      sendEmpty(res, 500);
    }
  }
}
