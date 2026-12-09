import Anthropic from '@anthropic-ai/sdk';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { ANTHROPIC } from '../../claude/providers/anthropic.provider';
import { ChatOptions } from '../../claude/config/chat-options';
import { dotnetJson } from '../../../common/utils/dotnet-json';
import {
  isObject,
  propertyText,
  scalarText,
  tryDouble,
} from '../../../common/utils/json-input';
import type { Conversation } from '../../conversations/models/conversation';
import {
  serializeMessages,
  type TurnRecord,
} from '../../conversations/services/conversation-repository.service';
import { ConversationStore } from '../../conversations/services/conversation-store.service';
import { ConversationSummarizer } from '../../conversations/services/conversation-summarizer.service';
import {
  McpError,
  resultJson,
  SpectMcpTools,
} from '../../mcp/services/spect-mcp-tools.service';
import {
  type ChatCommand,
  ChatEvents,
  type ChatResponse,
  emptyResponse,
  type EmitEvent,
  type ForumActionsBlock,
  forumActionsFor,
  type LastActiveThreadsBlock,
  type LastActiveUsersBlock,
  type MapBlock,
  type MapCommentsBlock,
  toolEvent,
  type UserActionsBlock,
  userActionsFor,
} from '../../responses/dto/chat-response.dto';
import { collectEntities } from '../../responses/utils/entity-extractor';
import { EntityResolver } from '../../responses/services/entity-resolver.service';
import { EntitySelection } from '../../responses/utils/entity-selection';
import {
  LOCATE_PLACES_TOOL,
  PlaceLocator,
} from '../../responses/services/place-locator.service';
import { InvalidEditError, isCancellation } from '../utils/errors';
import {
  activityCommand,
  assistantMessage,
  type ContentBlock,
  embeddedResource,
  FORUM_PROMPT,
  intArgument,
  LAST_ACTIVE_USERS_PROMPT,
  promptText,
  readPickedForum,
  readPickedUser,
  stringArgument,
  textBlock,
  toolResult,
  toParams,
  toResultContent,
  USER_PROMPT,
  userMessage,
  withCacheBreakpoint,
} from '../utils/messages';
import {
  describeSearch,
  isTrue,
  readBackfillChoice,
  readDisqusBlockChoice,
  readForumActivities,
  readHeatmaps,
  readIds,
  readMapMarkers,
  readSearchCriteria,
  readSlidingWordClouds,
  readUserChoices,
  readUserImages,
  readWordClouds,
} from '../tools/show-results';
import {
  BUILD_COMMENT_SEARCH_TOOL,
  BUILD_REGORING_SEARCH_TOOL,
  CLIENT_SIDE_TOOLS,
  GEOCODE_PLACE_TOOL,
  LOCATE_PLACES_DEFINITION,
  SHOW_RESULTS_DEFINITION,
  SHOW_RESULTS_TOOL,
  systemPrompt,
} from '../tools/tool-definitions';
import {
  attachVoteBlock,
  describeUserVotes,
  isVoteTool,
  readVoteQuery,
} from '../tools/vote-tools';

const MAX_MODEL_CALLS = 25;

/** Progress narration is a sentence or two; text longer than this is treated as the answer. */
const HOLD_LIMIT = 400;

/** Body of `POST /api/chat`. */
export type ChatRequest = {
  conversationId: string | null;
  message: string;
  command: ChatCommand | null;
  editTurnIndex: number | null;
};

/** Text of one model call, and how much of it has been sent to the client. */
class StreamedText {
  all = '';
  held = '';
  live = false;
  toolCall = false;
}

type ToolUse = { id: string; name: string; input: Record<string, unknown> };

/**
 * Runs one chat turn: streams Claude's answer, runs its tool calls on the Spect MCP server until it is done, and
 * builds the standard chat response.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    @Inject(ANTHROPIC) private readonly anthropic: Anthropic,
    private readonly mcp: SpectMcpTools,
    private readonly conversations: ConversationStore,
    private readonly entityResolver: EntityResolver,
    private readonly placeLocator: PlaceLocator,
    private readonly summarizer: ConversationSummarizer,
    private readonly options: ChatOptions,
  ) {}

  async runTurn(
    request: ChatRequest,
    emit: EmitEvent,
    signal: AbortSignal,
  ): Promise<ChatResponse> {
    const conversation = await this.conversations.getOrCreate(
      request.conversationId,
    );
    const release = await conversation.lock.acquire();
    let editSnapshot: ReturnType<Conversation['truncateTo']> | null = null;
    let historyLength = conversation.messages.length;
    const startedAt = new Date();
    try {
      signal.throwIfAborted();
      if (request.editTurnIndex !== null) {
        const editIndex = request.editTurnIndex;
        if (
          !request.conversationId ||
          request.conversationId.trim().length === 0 ||
          editIndex < 0 ||
          editIndex >= conversation.turnCount ||
          conversation.turnMessageCounts.length !== conversation.turnCount
        ) {
          throw new InvalidEditError(
            `There is no turn ${editIndex} in this conversation to edit.`,
          );
        }
        // Dropped in memory only: the stored turns are replaced when the new answer is saved, so a failed edit
        // loses nothing.
        editSnapshot = conversation.truncateTo(editIndex);
      }

      historyLength = conversation.messages.length;
      await emit(ChatEvents.conversation, { conversationId: conversation.id });
      if (request.command?.prompt === USER_PROMPT) {
        // Answered here without Claude: the picked user and the actions to choose from.
        return await this.runUserCommand(
          request,
          request.command,
          conversation,
          historyLength,
          startedAt,
          emit,
          signal,
        );
      }
      if (request.command?.prompt === FORUM_PROMPT) {
        // Answered here without Claude: the picked forum and the actions to choose from.
        return await this.runForumCommand(
          request,
          request.command,
          conversation,
          historyLength,
          startedAt,
          emit,
          signal,
        );
      }
      const activity = activityCommand(request.message, request.command);
      if (activity) {
        // Answered here without Claude: a block with the parameters, the client loads the list.
        return await this.runActivityCommand(
          request,
          activity,
          conversation,
          historyLength,
          startedAt,
          emit,
          signal,
        );
      }

      // Any other slash command: Claude gets the MCP prompt's text instead of the typed one.
      const claudeMessage = request.command
        ? await this.promptText(request.command, signal)
        : request.message;
      // The first prompt alone can be misleading ("hi", "and?"), so the summary is written after the answer.
      const { tools: mcpTools, instructions } = await this.mcp.getTools(
        CLIENT_SIDE_TOOLS,
        signal,
      );
      // Prompt cache, breakpoint 1: tools render before system, so this marker caches tools + system. Both are
      // identical for every user and conversation, so they get the 1-hour TTL to survive quiet periods.
      const tools = [
        ...mcpTools,
        SHOW_RESULTS_DEFINITION,
        LOCATE_PLACES_DEFINITION,
      ];
      const system: Anthropic.Beta.BetaTextBlockParam[] = [
        {
          type: 'text',
          text: systemPrompt(this.options.systemPrompt, instructions),
          cache_control: { type: 'ephemeral', ttl: '1h' },
        },
      ];

      const selection = new EntitySelection();
      let text = '';
      let stopReason: string | null = null;
      // The user turn to send next: the question first, then the results of each round of tool calls.
      let pending: ContentBlock[] = [textBlock(claudeMessage)];

      for (let call = 0; call < MAX_MODEL_CALLS; call++) {
        conversation.messages.push(userMessage(pending));
        const parameters: Anthropic.Beta.MessageCreateParamsStreaming = {
          model: this.options.model,
          max_tokens: this.options.maxTokens,
          system,
          tools,
          // Prompt cache, breakpoint 2: the last block of the newest user turn, so each call reads the whole
          // conversation so far from the cache. The marker is only on the copy sent, never in the stored history:
          // old markers would pile up past the 4-breakpoint limit, and the history must stay byte-identical for the
          // cache and for the thinking blocks in it.
          messages: [
            ...conversation.messages.slice(0, -1),
            withCacheBreakpoint(pending),
          ] as Anthropic.Beta.BetaMessageParam[],
          // Thinking is adaptive by default on current models; effort is the depth control. Keep it constant within
          // a conversation: changing it invalidates the cached messages.
          output_config: {
            effort: this.options
              .effort as Anthropic.Beta.BetaOutputConfig['effort'],
          },
          stream: true,
        };
        if (this.options.serverFallback) {
          // When a safety classifier declines the request, the API serves it with its default fallback model.
          parameters.betas = ['server-side-fallback-2026-07-01'];
          parameters.fallbacks = 'default';
        }

        const streamed = new StreamedText();
        const message = await this.stream(parameters, streamed, emit, signal);
        const usage = message.usage;
        this.logger.log(
          `Model call ${call + 1} of conversation ${conversation.id}: ${usage.input_tokens} input, ` +
            `${usage.cache_read_input_tokens ?? ''} cache read, ${usage.cache_creation_input_tokens ?? ''} cache write, ` +
            `${usage.output_tokens} output tokens, stop ${message.stop_reason ?? ''}`,
        );

        conversation.messages.push(assistantMessage(toParams(message.content)));
        stopReason = message.stop_reason ?? null;
        if (stopReason !== 'tool_use') {
          // The answer: send what was held back, and keep only this call's text.
          if (streamed.held.length > 0) {
            await emit(ChatEvents.text, { delta: streamed.held });
          }
          text = streamed.all;
          break;
        }

        const toolUses: ToolUse[] = message.content
          .filter((block) => block.type === 'tool_use')
          .map((block) => ({
            id: block.id,
            name: block.name,
            input: isObject(block.input) ? block.input : {},
          }));
        // All results of one assistant message go back in a single user message.
        pending = await whenAll(
          toolUses.map((toolUse) =>
            this.runTool(toolUse, conversation, selection, emit, signal),
          ),
        );
      }

      if (stopReason === 'tool_use') {
        // Out of model calls while Claude still wanted tools: drop the dangling turn so the conversation stays
        // valid, and say so.
        conversation.messages.splice(historyLength);
        const limitNote =
          'I stopped because the question needed too many tool calls. Try narrowing it down.';
        await emit(ChatEvents.text, { delta: limitNote });
        text += limitNote;
      } else if (stopReason === 'refusal' && text.length === 0) {
        const refusalNote = "I can't help with that request.";
        await emit(ChatEvents.text, { delta: refusalNote });
        text += refusalNote;
      }

      const resolved = this.entityResolver.resolve(
        selection,
        conversation.known,
        signal,
      );
      // Awaited together so a failure of one does not leave the other unobserved.
      const [userChoices, { users, comments, threads }] = await Promise.all([
        this.entityResolver.resolveUserChoices(selection.userChoices, signal),
        resolved,
      ]);
      const maps = await this.fillMapAuthors(selection.maps, signal);
      const cadreSheets = selection.cadreSheetUserIds.map((userId) => ({
        userId,
      }));
      await this.ensureSummary(
        conversation,
        request.message,
        text,
        request.command !== null,
        signal,
      );

      conversation.lastUsed = new Date();
      const response: ChatResponse = {
        ...emptyResponse(conversation.id, text),
        users,
        comments,
        threads,
        userImages: selection.userImages,
        cadreSheets,
        wordClouds: selection.wordClouds,
        slidingWordClouds: selection.slidingWordClouds,
        heatmaps: selection.heatmaps,
        commentSearches: selection.commentSearches,
        regoringSearches: selection.regoringSearches,
        forumActivities: selection.forumActivities,
        backfillChoices: selection.backfillChoices,
        disqusBlockChoices: selection.disqusBlockChoices,
        userChoices,
        userVotes: selection.userVotes,
        userVotesReceived: selection.userVotesReceived,
        userVoteBalances: selection.userVoteBalances,
        maps,
        mapComments: mapCommentsOf(maps),
        stopReason,
        summary: conversation.summary,
      };
      await this.saveTurn(
        conversation,
        request.message,
        response,
        historyLength,
        startedAt,
      );
      return response;
    } catch (error) {
      // Never keep a half-finished turn (for example a tool_use without its result): the next request would be
      // rejected.
      conversation.messages.splice(historyLength);
      if (editSnapshot) {
        conversation.restore(editSnapshot);
      }
      throw error;
    } finally {
      release();
    }
  }

  /**
   * Answers `/user @name`: gets the MCP prompt `user`, takes the user from its embedded `spect://users/{userId}`
   * resource, hydrates them from the Spect API and returns a user actions block. Claude is not called; the history
   * gets the turn, with the user's data, so a later question ("és mit írt ma?") still knows who was picked.
   */
  private async runUserCommand(
    request: ChatRequest,
    command: ChatCommand,
    conversation: Conversation,
    historyLength: number,
    startedAt: Date,
    emit: EmitEvent,
    signal: AbortSignal,
  ): Promise<ChatResponse> {
    const rawUserId = command.arguments?.userId;
    const userId = typeof rawUserId === 'string' ? rawUserId.trim() : null;
    await emit(
      ChatEvents.toolCall,
      toolEvent('user-command', USER_PROMPT, 'started'),
    );
    let resource: { uri: string; text: string } | null = null;
    if (userId) {
      try {
        resource = embeddedResource(
          await this.mcp.getPrompt(USER_PROMPT, { userId }, signal),
        );
      } catch (error) {
        if (!(error instanceof McpError)) {
          throw error;
        }
        // Unknown user: answered in the text, not as an error.
        this.logger.log(
          `The user prompt failed for ${userId}: ${error.message}`,
        );
      }
    }

    const picked = resource ? readPickedUser(resource.text) : null;
    await emit(
      ChatEvents.toolCall,
      toolEvent('user-command', USER_PROMPT, picked ? 'succeeded' : 'failed'),
    );

    const blocks: UserActionsBlock[] = [];
    let text: string;
    if (!picked) {
      text =
        'Nem találom ezt a felhasználót. Válaszd ki újra, vagy írd be a nevét.';
    } else {
      const user = await this.entityResolver.fetchUser(picked.userId, signal);
      blocks.push({
        userId: picked.userId,
        name: picked.name,
        user,
        actions: userActionsFor(
          picked.userId,
          picked.name,
          user !== null && user.disqusBlocked != null,
        ),
      });
      text = `${picked.name}: mit csináljak vele?`;
    }

    await emit(ChatEvents.text, { delta: text });
    const context = resource
      ? `[/user parancs: a felhasználó ezt a felhasználót választotta ki (${resource.uri}), és a kliens ` +
        `felkínálta a vele végezhető műveleteket. A felhasználó adatai:]\n${resource.text}`
      : `[/user parancs, a kiválasztott felhasználó (${userId ?? ''}) nem található.]`;
    return this.finishCommandTurn(
      request,
      conversation,
      context,
      text,
      historyLength,
      startedAt,
      signal,
      {
        userActions: blocks,
      },
    );
  }

  /**
   * Answers `/forum @présház`: gets the MCP prompt `forum`, takes the forum from its embedded
   * `spect://forums/{forumId}` resource, hydrates it from the Spect API and returns a forum actions block. Claude is
   * not called; the history gets the turn, with the forum's data.
   */
  private async runForumCommand(
    request: ChatRequest,
    command: ChatCommand,
    conversation: Conversation,
    historyLength: number,
    startedAt: Date,
    emit: EmitEvent,
    signal: AbortSignal,
  ): Promise<ChatResponse> {
    const forumId = stringArgument(command, 'forumId');
    await emit(
      ChatEvents.toolCall,
      toolEvent('forum-command', FORUM_PROMPT, 'started'),
    );
    let resource: { uri: string; text: string } | null = null;
    if (forumId !== null) {
      try {
        resource = embeddedResource(
          await this.mcp.getPrompt(FORUM_PROMPT, { forumId }, signal),
        );
      } catch (error) {
        if (!(error instanceof McpError)) {
          throw error;
        }
        // Unknown forum: answered in the text, not as an error.
        this.logger.log(
          `The forum prompt failed for ${forumId}: ${error.message}`,
        );
      }
    }

    const picked = resource ? readPickedForum(resource.text) : null;
    await emit(
      ChatEvents.toolCall,
      toolEvent('forum-command', FORUM_PROMPT, picked ? 'succeeded' : 'failed'),
    );

    const blocks: ForumActionsBlock[] = [];
    let text: string;
    if (!picked) {
      text = 'Nem találom ezt a fórumot. Válaszd ki újra, vagy írd be a nevét.';
    } else {
      const forum = await this.entityResolver.fetchForum(
        picked.forumId,
        signal,
      );
      blocks.push({
        forumId: picked.forumId,
        name: picked.name,
        deactivated: picked.deactivated,
        forum,
        actions: forumActionsFor(picked.forumId, picked.name),
      });
      text = picked.deactivated
        ? `${picked.name} (a gyűjtése szünetel): mit csináljak vele?`
        : `${picked.name}: mit csináljak vele?`;
    }

    await emit(ChatEvents.text, { delta: text });
    const context = resource
      ? `[/forum parancs: a felhasználó ezt a fórumot választotta ki (${resource.uri}), és a kliens ` +
        `felkínálta a vele végezhető műveleteket. A fórum adatai:]\n${resource.text}`
      : `[/forum parancs, a kiválasztott fórum (${forumId ?? ''}) nem található.]`;
    return this.finishCommandTurn(
      request,
      conversation,
      context,
      text,
      historyLength,
      startedAt,
      signal,
      {
        forumActions: blocks,
      },
    );
  }

  /**
   * Answers `/last_active_users` and `/last_active_threads` with a block of parameters only: the client loads and
   * shows the list. Claude is not called, so it costs no tokens; the history gets the turn, so a follow-up question
   * knows what was shown. A bad argument throws {@link McpError}, which fails the turn.
   */
  private async runActivityCommand(
    request: ChatRequest,
    command: ChatCommand,
    conversation: Conversation,
    historyLength: number,
    startedAt: Date,
    emit: EmitEvent,
    signal: AbortSignal,
  ): Promise<ChatResponse> {
    await emit(
      ChatEvents.toolCall,
      toolEvent('activity-command', command.prompt, 'started'),
    );
    const users: LastActiveUsersBlock[] = [];
    const threads: LastActiveThreadsBlock[] = [];
    let text: string;
    let context: string;
    try {
      const count = intArgument(command, 'count', 10);
      if (command.prompt === LAST_ACTIVE_USERS_PROMPT) {
        const forumId = stringArgument(command, 'forumId');
        users.push({ forumId, count: clampInt(count, 1, 200) });
        text =
          forumId === null
            ? 'A legutóbb aktív felhasználók láthatók.'
            : `A(z) ${forumId} fórum legutóbb aktív felhasználói láthatók.`;
        context =
          '[/last_active_users parancs: a kliens a legutóbb aktív felhasználókat mutatja ' +
          `(forumId: ${forumId ?? 'mind'}, fórumonként legfeljebb ${users[0].count}). Te nem látod a listát.]`;
      } else {
        const hours = clampInt(intArgument(command, 'hours', 24), 1, 168);
        const search = stringArgument(command, 'search');
        threads.push({ hours, count: clampInt(count, 1, 100), search });
        text =
          search === null
            ? `Az elmúlt ${hours} óra aktív szálai láthatók.`
            : `Az elmúlt ${hours} óra „${search}” szálai láthatók.`;
        context =
          `[/last_active_threads parancs: a kliens az elmúlt ${hours} óra aktív szálait mutatja ` +
          `(legfeljebb ${threads[0].count}, keresés: ${search ?? 'nincs'}). Te nem látod a listát.]`;
      }
    } catch (error) {
      if (error instanceof McpError) {
        await emit(
          ChatEvents.toolCall,
          toolEvent('activity-command', command.prompt, 'failed'),
        );
      }
      throw error;
    }

    await emit(
      ChatEvents.toolCall,
      toolEvent('activity-command', command.prompt, 'succeeded'),
    );
    await emit(ChatEvents.text, { delta: text });
    return this.finishCommandTurn(
      request,
      conversation,
      context,
      text,
      historyLength,
      startedAt,
      signal,
      {
        lastActiveUsers: users,
        lastActiveThreads: threads,
      },
    );
  }

  /** The history, summary and stored turn of a slash command answered without Claude. */
  private async finishCommandTurn(
    request: ChatRequest,
    conversation: Conversation,
    context: string,
    text: string,
    historyLength: number,
    startedAt: Date,
    signal: AbortSignal,
    blocks: Partial<ChatResponse>,
  ): Promise<ChatResponse> {
    conversation.messages.push(
      userMessage([textBlock(request.message + '\n\n' + context)]),
    );
    conversation.messages.push(assistantMessage([textBlock(text)]));
    await this.ensureSummary(conversation, request.message, text, true, signal);
    conversation.lastUsed = new Date();

    const response: ChatResponse = {
      ...emptyResponse(conversation.id, text),
      ...blocks,
      stopReason: 'end_turn',
      summary: conversation.summary,
    };
    await this.saveTurn(
      conversation,
      request.message,
      response,
      historyLength,
      startedAt,
    );
    return response;
  }

  /**
   * Writes the summary after the first turn. A slash command's answer names the conversation badly, so the first
   * ordinary turn after it writes the summary again.
   */
  private async ensureSummary(
    conversation: Conversation,
    message: string,
    answer: string,
    isCommand: boolean,
    signal: AbortSignal,
  ): Promise<void> {
    if (
      conversation.summary === null ||
      (conversation.summaryFromCommand && !isCommand)
    ) {
      conversation.summary = await this.summarizer.summarize(
        message,
        answer,
        signal,
      );
      conversation.summaryFromCommand = isCommand;
    }
  }

  private async promptText(
    command: ChatCommand,
    signal: AbortSignal,
  ): Promise<string> {
    if (typeof command.prompt !== 'string') {
      throw new TypeError('The command has no prompt.');
    }
    const args: Record<string, string> = {};
    for (const [key, value] of Object.entries(command.arguments ?? {})) {
      if (value !== null) {
        args[key] = value;
      }
    }
    return promptText(await this.mcp.getPrompt(command.prompt, args, signal));
  }

  /**
   * Stores the finished turn. It is not cancelled with the request: the answer is complete, so a client that
   * disconnects now must not lose it from the history.
   */
  private saveTurn(
    conversation: Conversation,
    message: string,
    response: ChatResponse,
    historyLength: number,
    startedAt: Date,
  ): Promise<void> {
    const index = conversation.turnCount++;
    conversation.turnMessageCounts.push(
      conversation.messages.length - historyLength,
    );
    const turn: TurnRecord = {
      id: `${conversation.id}-${index}`,
      conversationId: conversation.id,
      index,
      createdAt: startedAt,
      message,
      response: dotnetJson(response),
      messages: serializeMessages(conversation.messages.slice(historyLength)),
    };
    return this.conversations.saveTurn(conversation, turn, this.options.model);
  }

  /**
   * Streams one model call. Text Claude writes before a tool call ("Megkeresem a felhasználót…") is progress
   * narration, not the answer, so it is never sent. Text is held back until it is clearly the answer: once it is
   * longer than {@link HOLD_LIMIT}, it streams live; a shorter answer is sent when the call ends. When a tool call
   * starts, the held text is dropped and nothing more of that call is sent.
   */
  private async stream(
    parameters: Anthropic.Beta.MessageCreateParamsStreaming,
    streamed: StreamedText,
    emit: EmitEvent,
    signal: AbortSignal,
  ): Promise<Anthropic.Beta.BetaMessage> {
    const stream = this.anthropic.beta.messages.stream(parameters, { signal });
    for await (const event of stream) {
      if (
        event.type === 'content_block_start' &&
        event.content_block.type === 'tool_use'
      ) {
        streamed.toolCall = true;
        streamed.held = '';
      } else if (
        !streamed.toolCall &&
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        const delta = event.delta.text;
        streamed.all += delta;
        if (streamed.live) {
          await emit(ChatEvents.text, { delta });
        } else {
          streamed.held += delta;
          if (streamed.held.length > HOLD_LIMIT) {
            streamed.live = true;
            await emit(ChatEvents.text, { delta: streamed.held });
            streamed.held = '';
          }
        }
      }
    }
    return stream.finalMessage();
  }

  private async runTool(
    toolUse: ToolUse,
    conversation: Conversation,
    selection: EntitySelection,
    emit: EmitEvent,
    signal: AbortSignal,
  ): Promise<ContentBlock> {
    const input = toolUse.input;
    if (toolUse.name === LOCATE_PLACES_TOOL) {
      const { result, isError } = await this.placeLocator.locate(
        input,
        selection,
        signal,
      );
      await emit(
        ChatEvents.toolCall,
        toolEvent(toolUse.id, toolUse.name, isError ? 'failed' : 'succeeded'),
      );
      return toolResult(toolUse.id, result, isError);
    }

    if (toolUse.name === SHOW_RESULTS_TOOL) {
      selection.add(
        readIds(input, 'userIds'),
        readIds(input, 'commentIds'),
        readIds(input, 'threadIds'),
        readIds(input, 'cadreSheetUserIds'),
      );
      selection.addUserImages(readUserImages(input));
      selection.addWordClouds(readWordClouds(input));
      selection.addSlidingWordClouds(readSlidingWordClouds(input));
      selection.addHeatmaps(readHeatmaps(input));
      selection.addForumActivities(readForumActivities(input));
      selection.setBackfillChoice(readBackfillChoice(input));
      selection.setDisqusBlockChoice(readDisqusBlockChoice(input));
      selection.addMapMarkers(
        readMapMarkers(input).map((marker) => selection.completeMarker(marker)),
      );
      selection.addUserChoices(readUserChoices(input));
      return toolResult(toolUse.id, 'Attached. Now write the answer.');
    }

    await emit(
      ChatEvents.toolCall,
      toolEvent(toolUse.id, toolUse.name, 'started'),
    );
    if (isVoteTool(toolUse.name)) {
      // The block carries only the parameters: the client loads the votes from the API. Built here from Claude's
      // arguments, so without process the MCP server and the database are not touched.
      const vote = readVoteQuery(input);
      if ('error' in vote) {
        await emit(
          ChatEvents.toolCall,
          toolEvent(toolUse.id, toolUse.name, 'failed'),
        );
        return toolResult(
          toolUse.id,
          `The votes were not attached: ${vote.error}`,
          true,
        );
      }
      const confirmation = attachVoteBlock(toolUse.name, vote.query, selection);
      if (!isTrue(input, 'process')) {
        await emit(
          ChatEvents.toolCall,
          toolEvent(toolUse.id, toolUse.name, 'succeeded'),
        );
        return toolResult(toolUse.id, confirmation);
      }
    }

    if (
      (toolUse.name === BUILD_COMMENT_SEARCH_TOOL ||
        toolUse.name === BUILD_REGORING_SEARCH_TOOL) &&
      !isTrue(input, 'process')
    ) {
      const forRegorings = toolUse.name === BUILD_REGORING_SEARCH_TOOL;
      // Only the query goes to the client, as a block: built here from Claude's parameters without calling the MCP
      // server, so it never depends on the database. Claude does not see the comments.
      const criteria = readSearchCriteria(input);
      await emit(
        ChatEvents.toolCall,
        toolEvent(
          toolUse.id,
          toolUse.name,
          'error' in criteria ? 'failed' : 'succeeded',
        ),
      );
      if ('error' in criteria) {
        // Claude sees why, so it can fix the query and call again.
        return toolResult(
          toolUse.id,
          `The search was not built: ${criteria.error}`,
          true,
        );
      }
      if (forRegorings) {
        selection.addRegoringSearch(criteria.search);
      } else {
        selection.addCommentSearch(criteria.search);
      }
      const what = forRegorings ? 'regorings' : 'comments';
      return toolResult(
        toolUse.id,
        `Attached: the client runs this search and shows the ${what} (${describeSearch(criteria.search)}). ` +
          `You do not see the ${what}, so do not describe them; say in one sentence what is shown.`,
      );
    }

    try {
      const result = await this.mcp.call(toolUse.name, input, signal);
      if (result.isError !== true && result.structuredContent !== undefined) {
        collectEntities(result.structuredContent, conversation.known);
      }
      if (toolUse.name === GEOCODE_PLACE_TOOL && result.isError !== true) {
        recordGeocodedPlaces(input, resultJson(result), selection);
      }
      await emit(
        ChatEvents.toolCall,
        toolEvent(
          toolUse.id,
          toolUse.name,
          result.isError === true ? 'failed' : 'succeeded',
        ),
      );
      if (isVoteTool(toolUse.name) && result.isError !== true) {
        // With process: Claude works from the statistics, but never gets the comment list.
        return toolResult(toolUse.id, describeUserVotes(result));
      }
      return toolResult(
        toolUse.id,
        toResultContent(result),
        result.isError === true,
      );
    } catch (error) {
      if (isCancellation(error, signal)) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Tool ${toolUse.name} failed: ${message}`);
      await emit(
        ChatEvents.toolCall,
        toolEvent(toolUse.id, toolUse.name, 'failed'),
      );
      return toolResult(toolUse.id, `The tool failed: ${message}`, true);
    }
  }

  /**
   * Fills the author of every map marker that names a comment but no author (Claude gives the comment ID, the author
   * comes from the comment itself). The comments are not attached to the answer: each marker has its `commentId` and
   * the UI loads the comments with `POST /api/comments/by-ids`.
   */
  private async fillMapAuthors(
    maps: MapBlock[],
    signal: AbortSignal,
  ): Promise<MapBlock[]> {
    const needed = [
      ...new Set(
        maps
          .flatMap((map) => map.markers)
          .filter(
            (marker) => marker.commentId !== null && marker.userId === null,
          )
          .map((marker) => marker.commentId as string),
      ),
    ];
    if (needed.length === 0) {
      return maps;
    }
    const authors = new Map<string, string>();
    for (const comment of await this.entityResolver.fetchCommentsByIds(
      needed,
      signal,
    )) {
      const body = isObject(comment.commentBody) ? comment.commentBody : null;
      const commentId =
        typeof body?.disqusId === 'string' ? body.disqusId : null;
      const author = isObject(body?.author) ? body.author : null;
      const userId = typeof author?.userId === 'string' ? author.userId : null;
      if (commentId !== null && userId !== null && !authors.has(commentId)) {
        authors.set(commentId, userId);
      }
    }
    return maps.map((map) => ({
      markers: map.markers.map((marker) =>
        marker.userId === null &&
        marker.commentId !== null &&
        authors.has(marker.commentId)
          ? { ...marker, userId: authors.get(marker.commentId) as string }
          : marker,
      ),
    }));
  }
}

/** Like `Task.WhenAll`: waits for every task, then fails with the first error, if any. */
const whenAll = async <T>(tasks: Promise<T>[]): Promise<T[]> => {
  const settled = await Promise.allSettled(tasks);
  const failed = settled.find((result) => result.status === 'rejected');
  if (failed) {
    throw failed.reason;
  }
  return settled.map((result) => (result as PromiseFulfilledResult<T>).value);
};

const clampInt = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** The comment IDs of the markers, each once, in marker order: the block the client loads the comments from. */
const mapCommentsOf = (maps: MapBlock[]): MapCommentsBlock[] => {
  const ids = [
    ...new Set(
      maps
        .flatMap((map) => map.markers)
        .map((marker) => marker.commentId)
        .filter((id): id is string => id !== null),
    ),
  ];
  return ids.length === 0 ? [] : [{ commentIds: ids }];
};

/**
 * Remembers the coordinates a geocoding call returned, with the address and the comment Claude named for the place,
 * so a map marker keeps them even when `show_results` omits them.
 */
const recordGeocodedPlaces = (
  input: Record<string, unknown>,
  json: unknown,
  selection: EntitySelection,
): void => {
  if (isObject(json) && Object.hasOwn(json, 'result')) {
    json = json.result;
  }
  if (!Array.isArray(json)) {
    return;
  }
  const commentId = Object.hasOwn(input, 'commentId')
    ? scalarText(input.commentId)
    : null;
  for (const place of json) {
    if (!isObject(place)) {
      continue;
    }
    const lat = tryDouble(place.lat);
    const lon = tryDouble(place.lon);
    if (lat !== null && lon !== null) {
      selection.recordGeocode(
        lat,
        lon,
        commentId,
        null,
        propertyText(place, 'displayName'),
      );
    }
  }
};
