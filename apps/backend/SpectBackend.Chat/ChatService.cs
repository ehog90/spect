using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Anthropic;
using Anthropic.Models.Beta;
using Anthropic.Models.Beta.Messages;
using ModelContextProtocol.Protocol;
using SpectBackend.Chat.Conversations;
using SpectBackend.Chat.Mcp;
using SpectBackend.Chat.Responses;
using SpectBackend.Chat.Responses.Blocks;
using SpectBackend.Extensions;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Utils;

namespace SpectBackend.Chat;

/// <summary>Callback that sends one server-sent event (<see cref="ChatEvents"/>) to the client.</summary>
public delegate Task EmitEvent(string eventName, object payload);

/// <summary>
/// Runs one chat turn: streams Claude's answer, runs its tool calls on the Spect MCP server until it is done, and
/// builds the standard <see cref="ChatResponse"/>.
/// </summary>
public sealed class ChatService(
    AnthropicClient anthropic,
    SpectMcpTools mcp,
    ConversationStore conversations,
    EntityResolver entityResolver,
    PlaceLocator placeLocator,
    ConversationSummarizer summarizer,
    ChatOptions options,
    ILogger<ChatService> logger)
{
    private const int MaxModelCalls = 25;
    private const string ShowResultsToolName = "show_results";

    /// <summary>MCP tool that only builds a comment search; its result becomes a <see cref="CommentSearchBlock"/>.</summary>
    private const string BuildCommentSearchToolName = "build_comment_search";

    /// <summary>MCP tool that only builds a regoring search; its result becomes a <see cref="RegoringSearchBlock"/>.</summary>
    private const int MaxForumActivityDays = 7;

    private const string BuildRegoringSearchToolName = "build_regoring_search";

    /// <summary>
    /// MCP tools that, without <c>process</c>, are not called: their arguments become a vote block
    /// (<see cref="UserVotesBlock"/>, <see cref="UserVotesReceivedBlock"/>, <see cref="UserVoteBalanceBlock"/>) and the
    /// client loads the votes. With <c>process</c> they run, and Claude also gets the statistics.
    /// </summary>
    private const string GetUserVotesToolName = "get_user_votes";

    private const string GetUserVotesReceivedToolName = "get_user_votes_received";
    private const string GetUserVoteBalanceToolName = "get_user_vote_balance";

    private static bool IsVoteTool(string name) =>
        name is GetUserVotesToolName or GetUserVotesReceivedToolName or GetUserVoteBalanceToolName;

    private const int DefaultUserVotesLimit = 50;

    /// <summary>The validated arguments of a vote tool.</summary>
    private sealed record VoteQuery(string UserId, string Vote, DateTimeOffset From, DateTimeOffset To,
        double? LastHours, int Limit);

    /// <summary>
    /// The arguments of a vote tool, with the same rules as the MCP tools and the API (the window is fixed now, so the
    /// stored answer shows the same period later). Null, with <paramref name="error"/>, when they are invalid.
    /// </summary>
    private static VoteQuery? ReadVoteQuery(IReadOnlyDictionary<string, JsonElement> input, out string? error)
    {
        error = null;
        if (!input.TryGetValue("userId", out var userIdValue) || ReadScalar(userIdValue) is not { } userId)
        {
            error = "userId is required: use the Disqus user ID (search_users finds it from a name).";
            return null;
        }

        var vote = input.TryGetValue("vote", out var voteValue) && voteValue.ValueKind == JsonValueKind.String
            ? voteValue.GetString()
            : null;
        if (!MongoDaoExtensions.TryParseVoteFilter(vote, out var upvotes))
        {
            error = "vote must be all, up or down.";
            return null;
        }

        double? lastHours = input.TryGetValue("lastHours", out var hoursValue) &&
                            hoursValue.ValueKind == JsonValueKind.Number
            ? hoursValue.GetDouble()
            : null;
        var from = input.TryGetValue("from", out var fromValue) ? ReadScalar(fromValue) : null;
        var to = input.TryGetValue("to", out var toValue) ? ReadScalar(toValue) : null;
        DateTimeOffset start, end;
        try
        {
            (start, end) = TimeRange.Resolve(lastHours, from, to);
        }
        catch (ArgumentException exception)
        {
            error = exception.Message;
            return null;
        }

        var limit = input.TryGetValue("limit", out var limitValue) && limitValue.TryGetInt32(out var parsed)
            ? Math.Clamp(parsed, 0, 200)
            : DefaultUserVotesLimit;
        return new VoteQuery(userId, MongoDaoExtensions.VoteFilterName(upvotes), start, end,
            from is null && to is null ? lastHours ?? 24 : null, limit);
    }

    /// <summary>Adds the block of a vote tool call; returns what Claude gets without <c>process</c>.</summary>
    private static string AttachVoteBlock(string toolName, VoteQuery query, EntitySelection selection)
    {
        var kind = query.Vote switch { "up" => "upvotes", "down" => "downvotes", _ => "upvotes and downvotes" };
        string shown;
        lock (selection)
        {
            switch (toolName)
            {
                case GetUserVotesReceivedToolName:
                    selection.AddUserVotesReceived(new UserVotesReceivedBlock(query.UserId, query.Vote, query.From,
                        query.To, query.LastHours, query.Limit));
                    shown = $"the {kind} the comments of user {query.UserId} posted from {query.From:O} to " +
                            $"{query.To:O} received, with the statistics (the voters) and the voted comments";
                    break;
                case GetUserVoteBalanceToolName:
                    selection.AddUserVoteBalance(new UserVoteBalanceBlock(query.UserId, query.Vote, query.From,
                        query.To, query.LastHours));
                    shown = $"the {kind} user {query.UserId} gave and received on comments posted from " +
                            $"{query.From:O} to {query.To:O}, side by side, with the users on the other end";
                    break;
                default:
                    selection.AddUserVotes(new UserVotesBlock(query.UserId, query.Vote, query.From, query.To,
                        query.LastHours, query.Limit));
                    shown = $"the {kind} of user {query.UserId} on comments posted from {query.From:O} to " +
                            $"{query.To:O}, with the statistics and the voted comments";
                    break;
            }
        }

        return $"Attached: the client loads and shows {shown}. You do not see them, so do not give numbers or " +
               "describe them; say in one sentence what is shown.";
    }

    private static string? ReadScalar(JsonElement value) =>
        value.ValueKind is JsonValueKind.String or JsonValueKind.Number && value.ToString().Trim() is { Length: > 0 } text
            ? text
            : null;

    /// <summary>The result of a vote tool (with <c>process</c>) without the comment list.</summary>
    private static string DescribeUserVotes(CallToolResult result)
    {
        var json = result.StructuredContent?.GetRawText() ??
                   result.Content.OfType<TextContentBlock>().FirstOrDefault()?.Text ?? "{}";
        JsonObject statistics;
        try
        {
            statistics = JsonNode.Parse(json) as JsonObject ?? new JsonObject();
        }
        catch (JsonException)
        {
            statistics = new JsonObject();
        }

        foreach (var key in statistics.Select(pair => pair.Key)
                     .Where(key => string.Equals(key, "comments", StringComparison.OrdinalIgnoreCase)).ToList())
        {
            statistics.Remove(key);
        }

        return statistics.ToJsonString() + "\n\n" +
               "Attached: the client also shows these statistics (and the voted comments, if any). You do not see " +
               "the comments, so do not describe their content; answer from the statistics, briefly.";
    }

    public async Task<ChatResponse> RunTurnAsync(ChatRequest request, EmitEvent emit,
        CancellationToken cancellationToken)
    {
        var conversation = await conversations.GetOrCreateAsync(request.ConversationId, cancellationToken);
        await conversation.Lock.WaitAsync(cancellationToken);
        TruncationSnapshot? editSnapshot = null;
        var historyLength = conversation.Messages.Count;
        var startedAt = DateTime.UtcNow;
        try
        {
            if (request.EditTurnIndex is { } editIndex)
            {
                if (string.IsNullOrWhiteSpace(request.ConversationId) || editIndex < 0 ||
                    editIndex >= conversation.TurnCount || conversation.TurnMessageCounts.Count != conversation.TurnCount)
                {
                    throw new InvalidEditException(
                        $"There is no turn {editIndex} in this conversation to edit.");
                }

                // Dropped in memory only: the stored turns are replaced when the new answer is saved, so a failed
                // edit loses nothing.
                editSnapshot = conversation.TruncateTo(editIndex);
            }

            historyLength = conversation.Messages.Count;
            await emit(ChatEvents.Conversation, new ChatEvents.ConversationEvent(conversation.Id));
            if (request.Command is { Prompt: UserPromptName } userCommand)
            {
                // Answered here without Claude: the picked user and the actions to choose from.
                return await RunUserCommandAsync(request, userCommand, conversation, historyLength, startedAt, emit,
                    cancellationToken);
            }

            if (request.Command is { Prompt: ForumPromptName } forumCommand)
            {
                // Answered here without Claude: the picked forum and the actions to choose from.
                return await RunForumCommandAsync(request, forumCommand, conversation, historyLength, startedAt,
                    emit, cancellationToken);
            }

            if (ActivityCommand(request) is { } activityCommand)
            {
                // Answered here without Claude: a block with the parameters, the client loads the list.
                return await RunActivityCommandAsync(request, activityCommand, conversation, historyLength, startedAt,
                    emit, cancellationToken);
            }

            // Any other slash command: Claude gets the MCP prompt's text instead of the typed one.
            var claudeMessage = request.Command is { } command
                ? await PromptTextAsync(command, cancellationToken)
                : request.Message;
            // The first prompt alone can be misleading ("hi", "and?"), so the summary is written after the answer.
                        var (mcpTools, instructions) = await mcp.GetToolsAsync(ClientSideTools, cancellationToken);
            // Prompt cache, breakpoint 1: tools render before system, so this marker caches tools + system. Both are
            // identical for every user and conversation, so they get the 1-hour TTL to survive quiet periods.
            List<BetaToolUnion> tools = [.. mcpTools, ShowResultsTool, LocatePlacesTool];
            List<BetaTextBlockParam> system =
            [
                new()
                {
                    Text = SystemPrompt(options.SystemPrompt, instructions),
                    CacheControl = new BetaCacheControlEphemeral { Ttl = Ttl.Ttl1h }
                }
            ];

            var selection = new EntitySelection();
            var text = new StringBuilder();
            string? stopReason = null;
            // The user turn to send next: the question first, then the results of each round of tool calls.
            List<BetaContentBlockParam> pending = [new BetaTextBlockParam { Text = claudeMessage }];

            for (var call = 0; call < MaxModelCalls; call++)
            {
                conversation.Messages.Add(new BetaUserMessageParam { Content = pending });
                var parameters = new MessageCreateParams
                {
                    Model = options.Model,
                    MaxTokens = options.MaxTokens,
                    System = system,
                    Tools = tools,
                    // Prompt cache, breakpoint 2: the last block of the newest user turn, so each call reads the
                    // whole conversation so far from the cache. The marker is only on the copy sent, never in the
                    // stored history: old markers would pile up past the 4-breakpoint limit, and the history must
                    // stay byte-identical for the cache and for the thinking blocks in it.
                    Messages = [.. conversation.Messages.SkipLast(1), WithCacheBreakpoint(pending)],
                    // Thinking is adaptive by default on current models; effort is the depth control. Keep it
                    // constant within a conversation: changing it invalidates the cached messages.
                    OutputConfig = BetaOutputConfig.FromRawUnchecked(new Dictionary<string, JsonElement>
                    {
                        ["effort"] = JsonSerializer.SerializeToElement(options.Effort)
                    })
                };
                if (options.ServerFallback)
                {
                    // When a safety classifier declines the request, the API serves it with its default fallback model.
                    parameters = parameters with
                    {
                        Betas = [AnthropicBeta.ServerSideFallback2026_07_01],
                        Fallbacks = new Default()
                    };
                }

                var streamed = new StreamedText();
                var message = await StreamAsync(parameters, streamed, emit, cancellationToken);
                logger.LogInformation(
                    "Model call {Call} of conversation {Conversation}: {Input} input, {CacheRead} cache read, " +
                    "{CacheWrite} cache write, {Output} output tokens, stop {StopReason}",
                    call + 1, conversation.Id, message.Usage.InputTokens, message.Usage.CacheReadInputTokens,
                    message.Usage.CacheCreationInputTokens, message.Usage.OutputTokens, message.StopReason?.Raw());

                conversation.Messages.Add(new BetaAssistantMessageParam
                {
                    Content = ToParams(message.Content)
                });
                stopReason = message.StopReason?.Raw();
                if (stopReason != "tool_use")
                {
                    // The answer: send what was held back, and keep only this call's text.
                    if (streamed.Held.Length > 0)
                    {
                        await emit(ChatEvents.Text, new ChatEvents.TextEvent(streamed.Held.ToString()));
                    }

                    text.Clear().Append(streamed.All);
                    break;
                }

                var toolUses = message.Content
                    .Select(block => block.TryPickToolUse(out var toolUse) ? toolUse : null)
                    .OfType<BetaToolUseBlock>()
                    .ToList();
                // All results of one assistant message go back in a single user message.
                var results = await Task.WhenAll(toolUses.Select(toolUse =>
                    RunToolAsync(toolUse, conversation, selection, emit, cancellationToken)));
                pending = results.Select(result => (BetaContentBlockParam)result).ToList();
            }

            if (stopReason == "tool_use")
            {
                // Out of model calls while Claude still wanted tools: drop the dangling turn so the conversation
                // stays valid, and say so.
                conversation.Messages.RemoveRange(historyLength, conversation.Messages.Count - historyLength);
                const string limitNote = "I stopped because the question needed too many tool calls. Try narrowing it down.";
                await emit(ChatEvents.Text, new ChatEvents.TextEvent(limitNote));
                text.Append(limitNote);
            }
            else if (stopReason == "refusal" && text.Length == 0)
            {
                const string refusalNote = "I can't help with that request.";
                await emit(ChatEvents.Text, new ChatEvents.TextEvent(refusalNote));
                text.Append(refusalNote);
            }

            var resolveTask = entityResolver.ResolveAsync(selection, conversation.Known, cancellationToken);
            var userChoices = await entityResolver.ResolveUserChoicesAsync(selection.UserChoices, cancellationToken);
            var (users, comments, threads) = await resolveTask;
            var maps = await FillMapAuthorsAsync(selection.Maps, cancellationToken);
            var cadreSheets = selection.CadreSheetUserIds.Select(userId => new CadreSheetBlock(userId)).ToList();
            await EnsureSummaryAsync(conversation, request.Message, text.ToString(), request.Command is not null,
                cancellationToken);

            conversation.LastUsed = DateTimeOffset.UtcNow;
            var response = new ChatResponse(conversation.Id, text.ToString(), users, comments, threads,
                selection.UserImages,
                cadreSheets,
                selection.WordClouds, selection.SlidingWordClouds, selection.Heatmaps, selection.CommentSearches,
                selection.RegoringSearches, selection.ForumActivities, selection.BackfillChoices,
                selection.DisqusBlockChoices,
                userChoices,
                [],
                selection.UserVotes,
                selection.UserVotesReceived,
                selection.UserVoteBalances,
                [], [], [],
                maps,
                MapCommentsOf(maps),
                stopReason, conversation.Summary);
            await SaveTurnAsync(conversation, request.Message, response, historyLength, startedAt);
            return response;
        }
        catch
        {
            // Never keep a half-finished turn (for example a tool_use without its result): the next request would
            // be rejected.
            conversation.Messages.RemoveRange(historyLength, conversation.Messages.Count - historyLength);
            if (editSnapshot is not null)
            {
                conversation.Restore(editSnapshot);
            }

            throw;
        }
        finally
        {
            conversation.Lock.Release();
        }
    }

    /// <summary>The MCP prompt behind the <c>/user</c> command.</summary>
    private const string UserPromptName = "user";

    /// <summary>
    /// Answers <c>/user @name</c>: gets the MCP prompt <c>user</c>, takes the user from its embedded
    /// <c>spect://users/{userId}</c> resource, hydrates them from the Spect API and returns a
    /// <see cref="UserActionsBlock"/>. Claude is not called; the history gets the turn, with the user's data, so a
    /// later question ("és mit írt ma?") still knows who was picked.
    /// </summary>
    private async Task<ChatResponse> RunUserCommandAsync(ChatRequest request, ChatCommand command,
        Conversation conversation, int historyLength, DateTime startedAt, EmitEvent emit,
        CancellationToken cancellationToken)
    {
        var userId = command.Arguments?.GetValueOrDefault("userId")?.Trim();
        await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent("user-command", UserPromptName, "started"));
        TextResourceContents? resource = null;
        if (!string.IsNullOrEmpty(userId))
        {
            try
            {
                var prompt = await mcp.GetPromptAsync(UserPromptName,
                    new Dictionary<string, string> { ["userId"] = userId }, cancellationToken);
                resource = prompt.Messages.Select(message => message.Content).OfType<EmbeddedResourceBlock>()
                    .Select(block => block.Resource).OfType<TextResourceContents>().FirstOrDefault();
            }
            catch (ModelContextProtocol.McpException exception)
            {
                // Unknown user: answered in the text, not as an error.
                logger.LogInformation("The user prompt failed for {UserId}: {Message}", userId, exception.Message);
            }
        }

        var picked = resource is null ? null : PickedUser.Read(resource.Text);
        await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent("user-command", UserPromptName,
            picked is null ? "failed" : "succeeded"));

        List<UserActionsBlock> blocks = [];
        string text;
        if (picked is null)
        {
            text = "Nem találom ezt a felhasználót. Válaszd ki újra, vagy írd be a nevét.";
        }
        else
        {
            var user = await entityResolver.FetchUserAsync(picked.UserId, cancellationToken);
            blocks.Add(new UserActionsBlock(picked.UserId, picked.Name, user,
                UserActionsBlock.For(picked.UserId, picked.Name, user?.DisqusBlocked is not null)));
            text = $"{picked.Name}: mit csináljak vele?";
        }

        await emit(ChatEvents.Text, new ChatEvents.TextEvent(text));
        var context = resource is null
            ? $"[/user parancs, a kiválasztott felhasználó ({userId}) nem található.]"
            : $"[/user parancs: a felhasználó ezt a felhasználót választotta ki ({resource.Uri}), és a kliens " +
              $"felkínálta a vele végezhető műveleteket. A felhasználó adatai:]\n{resource.Text}";
        conversation.Messages.Add(new BetaUserMessageParam
        {
            Content = new List<BetaContentBlockParam>
            {
                new BetaTextBlockParam { Text = request.Message + "\n\n" + context }
            }
        });
        conversation.Messages.Add(new BetaAssistantMessageParam
        {
            Content = new List<BetaContentBlockParam> { new BetaTextBlockParam { Text = text } }
        });
        await EnsureSummaryAsync(conversation, request.Message, text, true, cancellationToken);
        conversation.LastUsed = DateTimeOffset.UtcNow;

        var response = new ChatResponse(conversation.Id, text, [], [], [], [], [], [], [], [], [], [], [], [], [], [],
            blocks, [], [], [], [], [], [], [], [], "end_turn", conversation.Summary);
        await SaveTurnAsync(conversation, request.Message, response, historyLength, startedAt);
        return response;
    }

    /// <summary>The MCP prompt behind the <c>/forum</c> command.</summary>
    private const string ForumPromptName = "forum";

    /// <summary>
    /// Answers <c>/forum @présház</c>: gets the MCP prompt <c>forum</c>, takes the forum from its embedded
    /// <c>spect://forums/{forumId}</c> resource, hydrates it from the Spect API and returns a
    /// <see cref="ForumActionsBlock"/>. Claude is not called; the history gets the turn, with the forum's data, so a
    /// later question ("és mi történt ma?") still knows which forum was picked.
    /// </summary>
    private async Task<ChatResponse> RunForumCommandAsync(ChatRequest request, ChatCommand command,
        Conversation conversation, int historyLength, DateTime startedAt, EmitEvent emit,
        CancellationToken cancellationToken)
    {
        var forumId = StringArgument(command, "forumId");
        await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent("forum-command", ForumPromptName, "started"));
        TextResourceContents? resource = null;
        if (forumId is not null)
        {
            try
            {
                var prompt = await mcp.GetPromptAsync(ForumPromptName,
                    new Dictionary<string, string> { ["forumId"] = forumId }, cancellationToken);
                resource = prompt.Messages.Select(message => message.Content).OfType<EmbeddedResourceBlock>()
                    .Select(block => block.Resource).OfType<TextResourceContents>().FirstOrDefault();
            }
            catch (ModelContextProtocol.McpException exception)
            {
                // Unknown forum: answered in the text, not as an error.
                logger.LogInformation("The forum prompt failed for {ForumId}: {Message}", forumId, exception.Message);
            }
        }

        var picked = resource is null ? null : PickedForum.Read(resource.Text);
        await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent("forum-command", ForumPromptName,
            picked is null ? "failed" : "succeeded"));

        List<ForumActionsBlock> blocks = [];
        string text;
        if (picked is null)
        {
            text = "Nem találom ezt a fórumot. Válaszd ki újra, vagy írd be a nevét.";
        }
        else
        {
            var forum = await entityResolver.FetchForumAsync(picked.ForumId, cancellationToken);
            blocks.Add(new ForumActionsBlock(picked.ForumId, picked.Name, picked.Deactivated, forum,
                ForumActionsBlock.For(picked.ForumId, picked.Name)));
            text = picked.Deactivated
                ? $"{picked.Name} (a gyűjtése szünetel): mit csináljak vele?"
                : $"{picked.Name}: mit csináljak vele?";
        }

        await emit(ChatEvents.Text, new ChatEvents.TextEvent(text));
        var context = resource is null
            ? $"[/forum parancs, a kiválasztott fórum ({forumId}) nem található.]"
            : $"[/forum parancs: a felhasználó ezt a fórumot választotta ki ({resource.Uri}), és a kliens " +
              $"felkínálta a vele végezhető műveleteket. A fórum adatai:]\n{resource.Text}";
        conversation.Messages.Add(new BetaUserMessageParam
        {
            Content = new List<BetaContentBlockParam>
            {
                new BetaTextBlockParam { Text = request.Message + "\n\n" + context }
            }
        });
        conversation.Messages.Add(new BetaAssistantMessageParam
        {
            Content = new List<BetaContentBlockParam> { new BetaTextBlockParam { Text = text } }
        });
        await EnsureSummaryAsync(conversation, request.Message, text, true, cancellationToken);
        conversation.LastUsed = DateTimeOffset.UtcNow;

        var response = new ChatResponse(conversation.Id, text, [], [], [], [], [], [], [], [], [], [], [], [], [], [],
            [], [], [], [], [], [], blocks, [], [], "end_turn", conversation.Summary);
        await SaveTurnAsync(conversation, request.Message, response, historyLength, startedAt);
        return response;
    }

    /// <summary>The forum of a <c>spect://forums/{forumId}</c> resource (the MCP <c>WatchedForumDto</c> JSON).</summary>
    private sealed record PickedForum(string ForumId, string Name, bool Deactivated)
    {
        public static PickedForum? Read(string json)
        {
            try
            {
                using var document = JsonDocument.Parse(json);
                var root = document.RootElement;
                string? Get(string name) =>
                    root.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String &&
                    !string.IsNullOrWhiteSpace(value.GetString())
                        ? value.GetString()!.Trim()
                        : null;
                var forumId = Get("disqusId");
                if (forumId is null)
                {
                    return null;
                }

                var deactivated = root.TryGetProperty("deactivated", out var flag) &&
                                  flag.ValueKind == JsonValueKind.True;
                return new PickedForum(forumId, Get("name") ?? forumId, deactivated);
            }
            catch (JsonException)
            {
                return null;
            }
        }
    }

    /// <summary>The MCP prompts behind <c>/last_active_users</c> and <c>/last_active_threads</c>.</summary>
    private const string LastActiveUsersPromptName = "last_active_users";
    private const string LastActiveThreadsPromptName = "last_active_threads";

    /// <summary>
    /// The activity command of a request: its <c>command</c>, or, when none was sent, a message that is only
    /// <c>/last_active_users</c> or <c>/last_active_threads</c> (then without arguments). Null for anything else.
    /// </summary>
    private static ChatCommand? ActivityCommand(ChatRequest request)
    {
        if (request.Command is { } command)
        {
            return command.Prompt is LastActiveUsersPromptName or LastActiveThreadsPromptName ? command : null;
        }

        var typed = request.Message.Trim();
        return typed.StartsWith('/') && typed[1..] is LastActiveUsersPromptName or LastActiveThreadsPromptName
            ? new ChatCommand(typed[1..], null)
            : null;
    }

    /// <summary>
    /// Answers <c>/last_active_users</c> and <c>/last_active_threads</c> with a block of parameters only
    /// (<see cref="LastActiveUsersBlock"/>, <see cref="LastActiveThreadsBlock"/>): the client loads and shows the list.
    /// Claude is not called, so it costs no tokens; the history gets the turn, so a follow-up question knows what
    /// was shown. A bad argument throws <see cref="ModelContextProtocol.McpException"/>, which fails the turn.
    /// </summary>
    private async Task<ChatResponse> RunActivityCommandAsync(ChatRequest request, ChatCommand command,
        Conversation conversation, int historyLength, DateTime startedAt, EmitEvent emit,
        CancellationToken cancellationToken)
    {
        await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent("activity-command", command.Prompt, "started"));
        List<LastActiveUsersBlock> users = [];
        List<LastActiveThreadsBlock> threads = [];
        string text;
        string context;
        try
        {
            var count = IntArgument(command, "count", 10);
            if (command.Prompt == LastActiveUsersPromptName)
            {
                var forumId = StringArgument(command, "forumId");
                users.Add(new LastActiveUsersBlock(forumId, Math.Clamp(count, 1, 200)));
                text = forumId is null
                    ? "A legutóbb aktív felhasználók láthatók."
                    : $"A(z) {forumId} fórum legutóbb aktív felhasználói láthatók.";
                context = $"[/last_active_users parancs: a kliens a legutóbb aktív felhasználókat mutatja " +
                          $"(forumId: {forumId ?? "mind"}, fórumonként legfeljebb {users[0].Count}). Te nem látod a listát.]";
            }
            else
            {
                var hours = Math.Clamp(IntArgument(command, "hours", 24), 1, 168);
                var search = StringArgument(command, "search");
                threads.Add(new LastActiveThreadsBlock(hours, Math.Clamp(count, 1, 100), search));
                text = search is null
                    ? $"Az elmúlt {hours} óra aktív szálai láthatók."
                    : $"Az elmúlt {hours} óra „{search}” szálai láthatók.";
                context = $"[/last_active_threads parancs: a kliens az elmúlt {hours} óra aktív szálait mutatja " +
                          $"(legfeljebb {threads[0].Count}, keresés: {search ?? "nincs"}). Te nem látod a listát.]";
            }
        }
        catch (ModelContextProtocol.McpException)
        {
            await emit(ChatEvents.ToolCall,
                new ChatEvents.ToolCallEvent("activity-command", command.Prompt, "failed"));
            throw;
        }

        await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent("activity-command", command.Prompt, "succeeded"));
        await emit(ChatEvents.Text, new ChatEvents.TextEvent(text));
        conversation.Messages.Add(new BetaUserMessageParam
        {
            Content = new List<BetaContentBlockParam>
            {
                new BetaTextBlockParam { Text = request.Message + "\n\n" + context }
            }
        });
        conversation.Messages.Add(new BetaAssistantMessageParam
        {
            Content = new List<BetaContentBlockParam> { new BetaTextBlockParam { Text = text } }
        });
        await EnsureSummaryAsync(conversation, request.Message, text, true, cancellationToken);
        conversation.LastUsed = DateTimeOffset.UtcNow;

        var response = new ChatResponse(conversation.Id, text, [], [], [], [], [], [], [], [], [], [], [], [], [], [],
            [], [], [], [], users, threads, [], [], [], "end_turn", conversation.Summary);
        await SaveTurnAsync(conversation, request.Message, response, historyLength, startedAt);
        return response;
    }

    private static string? StringArgument(ChatCommand command, string name) =>
        command.Arguments?.GetValueOrDefault(name) is { } value && !string.IsNullOrWhiteSpace(value)
            ? value.Trim()
            : null;

    private static int IntArgument(ChatCommand command, string name, int defaultValue) =>
        StringArgument(command, name) is not { } value ? defaultValue
        : int.TryParse(value, System.Globalization.NumberStyles.Integer,
            System.Globalization.CultureInfo.InvariantCulture, out var number) ? number
        : throw new ModelContextProtocol.McpException($"{name} must be a whole number, got '{value}'.");

    /// <summary>The text of an MCP prompt, as Claude's message for a slash command other than <c>/user</c>.</summary>
    /// <summary>
    /// Writes the summary after the first turn. A slash command's answer names the conversation badly, so the first
    /// ordinary turn after it writes the summary again.
    /// </summary>
    private async Task EnsureSummaryAsync(Conversation conversation, string message, string answer, bool isCommand,
        CancellationToken cancellationToken)
    {
        if (conversation.Summary is null || (conversation.SummaryFromCommand && !isCommand))
        {
            conversation.Summary = await summarizer.SummarizeAsync(message, answer, cancellationToken);
            conversation.SummaryFromCommand = isCommand;
        }
    }

    private async Task<string> PromptTextAsync(ChatCommand command, CancellationToken cancellationToken)
    {
        var prompt = await mcp.GetPromptAsync(command.Prompt,
            command.Arguments ?? new Dictionary<string, string>(), cancellationToken);
        var parts = prompt.Messages.Select(message => message.Content switch
        {
            TextContentBlock textBlock => textBlock.Text,
            EmbeddedResourceBlock { Resource: TextResourceContents embedded } =>
                $"[{embedded.Uri}]\n{embedded.Text}",
            _ => null
        }).OfType<string>();
        return string.Join("\n\n", parts);
    }

    /// <summary>The user of a <c>spect://users/{userId}</c> resource (the MCP <c>UserDetails</c> JSON).</summary>
    private sealed record PickedUser(string UserId, string Name)
    {
        public static PickedUser? Read(string json)
        {
            try
            {
                using var document = JsonDocument.Parse(json);
                var root = document.RootElement;
                string? Get(string name) =>
                    root.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                        ? value.GetString()
                        : null;
                var userId = Get("userId");
                if (string.IsNullOrEmpty(userId))
                {
                    return null;
                }

                var otherName = root.TryGetProperty("otherNames", out var others) &&
                                others.ValueKind == JsonValueKind.Array
                    ? others.EnumerateArray().Where(n => n.ValueKind == JsonValueKind.String)
                        .Select(n => n.GetString()).FirstOrDefault(n => !string.IsNullOrWhiteSpace(n))
                    : null;
                return new PickedUser(userId, FormatName(Get("customName") ?? otherName, Get("disqusName"), userId));
            }
            catch (JsonException)
            {
                return null;
            }
        }

        /// <summary>The naming rule of the chat: <c>main (disqusName)</c>, without repeating the same name.</summary>
        public static string FormatName(string? main, string? disqusName, string userId)
        {
            var disqus = string.IsNullOrWhiteSpace(disqusName) ? null : disqusName.Trim();
            var first = string.IsNullOrWhiteSpace(main) ? null : main.Trim();
            return first is null ? disqus ?? userId
                : disqus is null || string.Equals(first, disqus, StringComparison.Ordinal) ? first
                : $"{first} ({disqus})";
        }
    }

    /// <summary>
    /// Stores the finished turn. It is not cancelled with the request: the answer is complete, so a client that
    /// disconnects now must not lose it from the history.
    /// </summary>
    private Task SaveTurnAsync(Conversation conversation, string message, ChatResponse response, int historyLength,
        DateTime startedAt)
    {
        var index = conversation.TurnCount++;
        conversation.TurnMessageCounts.Add(conversation.Messages.Count - historyLength);
        var turn = new ConversationTurnDocument
        {
            Id = $"{conversation.Id}-{index}",
            ConversationId = conversation.Id,
            Index = index,
            CreatedAt = startedAt,
            Message = message,
            ResponseJson = JsonSerializer.Serialize(response, ChatJson.Options),
            MessagesJson = ConversationRepository.SerializeMessages(conversation.Messages.Skip(historyLength))
        };
        return conversations.SaveTurnAsync(conversation, turn, options.Model, CancellationToken.None);
    }

    private Task<BetaMessage> StreamAsync(MessageCreateParams parameters, StreamedText streamed, EmitEvent emit,
        CancellationToken cancellationToken) =>
        // The SDK builds the final message; answer text is forwarded to the client on the way through.
        ForwardText(anthropic.Beta.Messages.CreateStreaming(parameters, cancellationToken), streamed, emit).Aggregate();

    /// <summary>
    /// Text Claude writes before a tool call ("Megkeresem a felhasználót…") is progress narration, not the answer,
    /// so it is never sent. Text is held back until it is clearly the answer: once it is longer than
    /// <see cref="StreamedText.HoldLimit"/>, it streams live; a shorter answer is sent when the call ends. When a
    /// tool call starts, the held text is dropped and nothing more of that call is sent.
    /// </summary>
    private static async IAsyncEnumerable<BetaRawMessageStreamEvent> ForwardText(
        IAsyncEnumerable<BetaRawMessageStreamEvent> stream, StreamedText streamed, EmitEvent emit)
    {
        await foreach (var streamEvent in stream)
        {
            if (streamEvent.TryPickContentBlockStart(out var blockStart) &&
                blockStart.ContentBlock.TryPickBetaToolUse(out _))
            {
                streamed.ToolCall = true;
                streamed.Held.Clear();
            }
            else if (!streamed.ToolCall && streamEvent.TryPickContentBlockDelta(out var blockDelta) &&
                     blockDelta.Delta.TryPickText(out var textDelta))
            {
                streamed.All.Append(textDelta.Text);
                if (streamed.Live)
                {
                    await emit(ChatEvents.Text, new ChatEvents.TextEvent(textDelta.Text));
                }
                else
                {
                    streamed.Held.Append(textDelta.Text);
                    if (streamed.Held.Length > StreamedText.HoldLimit)
                    {
                        streamed.Live = true;
                        await emit(ChatEvents.Text, new ChatEvents.TextEvent(streamed.Held.ToString()));
                        streamed.Held.Clear();
                    }
                }
            }

            yield return streamEvent;
        }
    }

    /// <summary>Text of one model call, and how much of it has been sent to the client.</summary>
    private sealed class StreamedText
    {
        /// <summary>Progress narration is a sentence or two; text longer than this is treated as the answer.</summary>
        public const int HoldLimit = 400;

        public StringBuilder All { get; } = new();
        public StringBuilder Held { get; } = new();
        public bool Live { get; set; }
        public bool ToolCall { get; set; }
    }

    private async Task<BetaToolResultBlockParam> RunToolAsync(BetaToolUseBlock toolUse, Conversation conversation,
        EntitySelection selection, EmitEvent emit, CancellationToken cancellationToken)
    {
        if (toolUse.Name == PlaceLocator.ToolName)
        {
            var (located, failed) = await placeLocator.LocateAsync(toolUse.Input, selection, cancellationToken);
            await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name,
                failed ? "failed" : "succeeded"));
            return new BetaToolResultBlockParam { ToolUseID = toolUse.ID, Content = located, IsError = failed };
        }

        if (toolUse.Name == ShowResultsToolName)
        {
            lock (selection)
            {
                selection.Add(ReadIds(toolUse.Input, "userIds"), ReadIds(toolUse.Input, "commentIds"),
                    ReadIds(toolUse.Input, "threadIds"),
                    ReadIds(toolUse.Input, "cadreSheetUserIds"));
                selection.AddUserImages(ReadUserImages(toolUse.Input));
                selection.AddWordClouds(ReadWordClouds(toolUse.Input));
                selection.AddSlidingWordClouds(ReadSlidingWordClouds(toolUse.Input));
                selection.AddHeatmaps(ReadHeatmaps(toolUse.Input));
                selection.AddForumActivities(ReadForumActivities(toolUse.Input));
                selection.SetBackfillChoice(ReadBackfillChoice(toolUse.Input));
                selection.SetDisqusBlockChoice(ReadDisqusBlockChoice(toolUse.Input));
                var markers = ReadMapMarkers(toolUse.Input).Select(selection.CompleteMarker).ToList();
                selection.AddMapMarkers(markers);
                selection.AddUserChoices(ReadUserChoices(toolUse.Input));
            }

            return new BetaToolResultBlockParam
            {
                ToolUseID = toolUse.ID,
                Content = "Attached. Now write the answer."
            };
        }

        await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name, "started"));
        if (IsVoteTool(toolUse.Name))
        {
            // The block carries only the parameters: the client loads the votes from the API. Built here from
            // Claude's arguments, so without process the MCP server and the database are not touched.
            var voteQuery = ReadVoteQuery(toolUse.Input, out var votesError);
            if (voteQuery is null)
            {
                await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name, "failed"));
                return new BetaToolResultBlockParam
                {
                    ToolUseID = toolUse.ID,
                    Content = $"The votes were not attached: {votesError}",
                    IsError = true
                };
            }

            var confirmation = AttachVoteBlock(toolUse.Name, voteQuery, selection);
            if (!IsTrue(toolUse.Input, "process"))
            {
                await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name, "succeeded"));
                return new BetaToolResultBlockParam
                {
                    ToolUseID = toolUse.ID,
                    Content = confirmation
                };
            }
        }

        if (toolUse.Name is BuildCommentSearchToolName or BuildRegoringSearchToolName &&
            !IsTrue(toolUse.Input, "process"))
        {
            var forRegorings = toolUse.Name == BuildRegoringSearchToolName;
            // Only the query goes to the client, as a block: built here from Claude's parameters without calling the
            // MCP server, so it never depends on the database. Claude does not see the comments.
            var search = ReadSearchCriteria(toolUse.Input, out var searchError);
            await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name,
                search is null ? "failed" : "succeeded"));
            if (search is null)
            {
                // Claude sees why, so it can fix the query and call again.
                return new BetaToolResultBlockParam
                {
                    ToolUseID = toolUse.ID,
                    Content = $"The search was not built: {searchError}",
                    IsError = true
                };
            }

            lock (selection)
            {
                if (forRegorings)
                {
                    selection.AddRegoringSearch(
                        new RegoringSearchBlock(search.Query, search.UserIds, search.ForumIds, search.Limit));
                }
                else
                {
                    selection.AddCommentSearch(search);
                }
            }

            return new BetaToolResultBlockParam
            {
                ToolUseID = toolUse.ID,
                Content =
                    $"Attached: the client runs this search and shows the {(forRegorings ? "regorings" : "comments")} ({DescribeSearch(search)}). " +
                    $"You do not see the {(forRegorings ? "regorings" : "comments")}, so do not describe them; say in one sentence what is shown."
            };
        }

        try
        {
            var result = await mcp.CallAsync(toolUse.Name, toolUse.Input, cancellationToken);
            if (result.IsError != true && result.StructuredContent is { } structured)
            {
                lock (conversation.Known)
                {
                    EntityExtractor.Collect(structured, conversation.Known);
                }
            }

            if (toolUse.Name == GeocodePlaceToolName && result.IsError != true)
            {
                RecordGeocodedPlaces(toolUse.Input, result, selection);
            }

            await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name,
                result.IsError == true ? "failed" : "succeeded"));
            if (IsVoteTool(toolUse.Name) && result.IsError != true)
            {
                // With process: Claude works from the statistics, but never gets the comment list.
                return new BetaToolResultBlockParam
                {
                    ToolUseID = toolUse.ID,
                    Content = DescribeUserVotes(result)
                };
            }

            return new BetaToolResultBlockParam
            {
                ToolUseID = toolUse.ID,
                Content = ToResultContent(result),
                IsError = result.IsError == true
            };
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            logger.LogWarning(exception, "Tool {Tool} failed", toolUse.Name);
            await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name, "failed"));
            return new BetaToolResultBlockParam
            {
                ToolUseID = toolUse.ID,
                Content = $"The tool failed: {exception.Message}",
                IsError = true
            };
        }
    }

    private static string? ScalarText(JsonElement value) =>
        value.ValueKind is JsonValueKind.String or JsonValueKind.Number && value.ToString().Trim() is { Length: > 0 } text
            ? text
            : null;

    private const string GeocodePlaceToolName = "geocode_place";

    /// <summary>
    /// Remembers the coordinates a geocoding call returned, with the address and the comment and author Claude named
    /// for the place, so a map marker keeps them even when <c>show_results</c> omits them.
    /// </summary>
    private static void RecordGeocodedPlaces(IReadOnlyDictionary<string, JsonElement> input,
        CallToolResult result, EntitySelection selection)
    {
        var json = result.StructuredContent is { } structured
            ? structured
            : JsonSerializer.Deserialize<JsonElement>(
                result.Content.OfType<TextContentBlock>().FirstOrDefault()?.Text ?? "[]");
        if (json.ValueKind == JsonValueKind.Object && json.TryGetProperty("result", out var wrapped))
        {
            json = wrapped;
        }

        if (json.ValueKind != JsonValueKind.Array)
        {
            return;
        }

        string? Text(JsonElement element, string name) =>
            element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value)
                ? ScalarText(value)
                : null;

        lock (selection)
        {
            foreach (var item in json.EnumerateArray())
            {
                // A list of places; the comment is in the arguments.
                var place = item;
                var commentId = input.TryGetValue("commentId", out var c) ? ScalarText(c) : null;
                string? userId = null;
                if (place.ValueKind == JsonValueKind.Object && place.TryGetProperty("lat", out var lat)
                    && lat.TryGetDouble(out var latitude) && place.TryGetProperty("lon", out var lon)
                    && lon.TryGetDouble(out var longitude))
                {
                    selection.RecordGeocode(latitude, longitude, commentId, userId, Text(place, "displayName"));
                }
            }
        }
    }

    private static List<Block> ToResultContent(CallToolResult result)
    {
        List<Block> content = [];
        foreach (var block in result.Content)
        {
            switch (block)
            {
                case TextContentBlock textBlock:
                    content.Add(new BetaTextBlockParam { Text = textBlock.Text });
                    break;
                case ImageContentBlock image:
                    content.Add(new BetaImageBlockParam
                    {
                        Source = new BetaBase64ImageSource
                        {
                            Data = Encoding.UTF8.GetString(image.Data.Span),
                            MediaType = image.MimeType
                        }
                    });
                    break;
            }
        }

        if (content.Count == 0)
        {
            content.Add(new BetaTextBlockParam { Text = "(no content)" });
        }

        return content;
    }

    /// <summary>A copy of a user turn with a 5-minute cache breakpoint on its last block.</summary>
    private static BetaUserMessageParam WithCacheBreakpoint(List<BetaContentBlockParam> content)
    {
        var cacheControl = new BetaCacheControlEphemeral();
        var last = content[^1];
        BetaContentBlockParam marked = last.TryPickToolResult(out var toolResult)
            ? toolResult with { CacheControl = cacheControl }
            : last.TryPickText(out var text)
                ? text with { CacheControl = cacheControl }
                : last;
        return new BetaUserMessageParam { Content = new List<BetaContentBlockParam>([.. content.SkipLast(1), marked]) };
    }

    /// <summary>Response blocks cannot be sent back as-is; rebuild each as its request counterpart.</summary>
    private static List<BetaContentBlockParam> ToParams(IReadOnlyList<BetaContentBlock> blocks)
    {
        List<BetaContentBlockParam> result = [];
        foreach (var block in blocks)
        {
            if (block.TryPickText(out var text))
            {
                result.Add(new BetaTextBlockParam { Text = text.Text });
            }
            else if (block.TryPickThinking(out var thinking))
            {
                // The signature must be kept unchanged, or the API rejects the history.
                result.Add(new BetaThinkingBlockParam { Thinking = thinking.Thinking, Signature = thinking.Signature });
            }
            else if (block.TryPickRedactedThinking(out var redacted))
            {
                result.Add(new BetaRedactedThinkingBlockParam { Data = redacted.Data });
            }
            else if (block.TryPickToolUse(out var toolUse))
            {
                result.Add(new BetaToolUseBlockParam { ID = toolUse.ID, Name = toolUse.Name, Input = toolUse.Input });
            }
            else if (block.TryPickFallback(out var fallback))
            {
                result.Add(new BetaFallbackBlockParam
                {
                    From = new BetaFallbackInfoParam { Model = fallback.From.Model },
                    To = new BetaFallbackInfoParam { Model = fallback.To.Model },
                    Trigger = JsonSerializer.SerializeToElement(fallback.Trigger)
                });
            }
        }

        return result;
    }

    private static IEnumerable<string> ReadIds(IReadOnlyDictionary<string, JsonElement> input, string name) =>
        input.TryGetValue(name, out var value) && value.ValueKind == JsonValueKind.Array
            ? value.EnumerateArray()
                .Where(item => item.ValueKind is JsonValueKind.String or JsonValueKind.Number)
                .Select(item => item.ToString())
                .Take(50)
            : [];

    private static IEnumerable<WordCloudBlock> ReadWordClouds(IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("wordClouds", out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray().Take(10))
        {
            if (item.ValueKind != JsonValueKind.Object ||
                !item.TryGetProperty("userId", out var userId) ||
                userId.ValueKind is not (JsonValueKind.String or JsonValueKind.Number) ||
                userId.ToString().Trim() is not { Length: > 0 } id)
            {
                continue;
            }

            int? days = item.TryGetProperty("days", out var daysValue) && daysValue.TryGetInt32(out var parsedDays)
                ? Math.Clamp(parsedDays, 1, 365)
                : null;
            var stem = !item.TryGetProperty("hungarianStem", out var stemValue) ||
                       stemValue.ValueKind != JsonValueKind.False;
            yield return new WordCloudBlock(id, days, stem);
        }
    }

    private static IEnumerable<SlidingWordCloudBlock> ReadSlidingWordClouds(
        IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("slidingWordClouds", out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray().Take(10))
        {
            if (item.ValueKind != JsonValueKind.Object ||
                !item.TryGetProperty("userId", out var userId) ||
                userId.ValueKind is not (JsonValueKind.String or JsonValueKind.Number) ||
                userId.ToString().Trim() is not { Length: > 0 } id)
            {
                continue;
            }

            int? days = item.TryGetProperty("days", out var daysValue) && daysValue.TryGetInt32(out var parsedDays)
                ? Math.Clamp(parsedDays, 1, 365)
                : null;
            // The API allows days + maxOffsetDays <= 365, so the offset is capped by the window actually used.
            int? maxOffset = item.TryGetProperty("maxOffsetDays", out var offsetValue) &&
                             offsetValue.TryGetInt32(out var parsedOffset)
                ? Math.Clamp(parsedOffset, 0, 365 - (days ?? 5))
                : null;
            var stem = !item.TryGetProperty("hungarianStem", out var stemValue) ||
                       stemValue.ValueKind != JsonValueKind.False;
            yield return new SlidingWordCloudBlock(id, days, maxOffset, stem);
        }
    }

    private const int DefaultUserImagesLimit = 12;

    private static IEnumerable<UserImagesBlock> ReadUserImages(IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("userImages", out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray().Take(10))
        {
            if (item.ValueKind != JsonValueKind.Object || ReadText(item, "userId") is not { } userId)
            {
                continue;
            }

            var limit = item.TryGetProperty("limit", out var limitValue) && limitValue.TryGetInt32(out var parsed)
                ? Math.Clamp(parsed, 1, 200)
                : DefaultUserImagesLimit;
            var kind = ReadText(item, "kind")?.ToLowerInvariant() switch
            {
                "static" => "STATIC",
                "animated" => "ANIMATED",
                _ => "ALL"
            };
            yield return new UserImagesBlock(userId, limit, kind, ReadText(item, "forumId"));
        }
    }

    private static IEnumerable<ForumActivityBlock> ReadForumActivities(IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("forumActivities", out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray().Take(10))
        {
            if (item.ValueKind != JsonValueKind.Object || ReadText(item, "forumId") is not { } forumId)
            {
                continue;
            }

            // Whole days, at most a week; one day when none is given.
            var days = item.TryGetProperty("days", out var daysValue) && daysValue.TryGetInt32(out var parsed)
                ? Math.Clamp(parsed, 1, MaxForumActivityDays)
                : 1;
            yield return new ForumActivityBlock(forumId, days);
        }
    }

    private const int MaxBackfillHours = 8760;

    /// <summary>The <c>backfillChoice</c> object of <c>show_results</c>; null when it was not given.</summary>
    private static BackfillChoiceBlock? ReadBackfillChoice(IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("backfillChoice", out var value) || value.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        int? hours = value.TryGetProperty("hours", out var hoursValue) && hoursValue.TryGetInt32(out var parsed)
            ? Math.Clamp(parsed, 1, MaxBackfillHours)
            : null;
        return new BackfillChoiceBlock(hours, BackfillChoiceBlock.AllOptions);
    }

    /// <summary>The comment IDs of the markers, each once, in marker order: the block the client loads the comments from.</summary>
    private static IReadOnlyList<MapCommentsBlock> MapCommentsOf(IReadOnlyList<MapBlock> maps)
    {
        var ids = maps.SelectMany(map => map.Markers).Select(marker => marker.CommentId)
            .OfType<string>().Distinct(StringComparer.Ordinal).ToList();
        return ids.Count == 0 ? [] : [new MapCommentsBlock(ids)];
    }

    /// <summary>
    /// Fills the author of every map marker that names a comment but no author (Claude gives the comment ID, the
    /// author comes from the comment itself). The comments are not attached to the answer: each marker has its
    /// <c>commentId</c> and the UI loads the comments with <c>POST /api/comments/by-ids</c>.
    /// </summary>
    private async Task<IReadOnlyList<MapBlock>> FillMapAuthorsAsync(IReadOnlyList<MapBlock> maps,
        CancellationToken cancellationToken)
    {
        var needed = maps.SelectMany(map => map.Markers)
            .Where(marker => marker.CommentId is not null && marker.UserId is null)
            .Select(marker => marker.CommentId!).Distinct(StringComparer.Ordinal).ToList();
        if (needed.Count == 0)
        {
            return maps;
        }

        var authors = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var comment in await entityResolver.FetchCommentsByIdsAsync(needed, cancellationToken))
        {
            if (comment.CommentBody?.DisqusId is { } commentId && comment.CommentBody.Author?.UserId is { } userId)
            {
                authors.TryAdd(commentId, userId);
            }
        }

        return maps.Select(map => new MapBlock(map.Markers
            .Select(marker => marker.UserId is null && marker.CommentId is { } id && authors.TryGetValue(id, out var author)
                ? marker with { UserId = author }
                : marker)
            .ToList())).ToList();
    }

    /// <summary>
    /// The <c>maps</c> markers of <c>show_results</c>. Entries without a label or with coordinates outside the valid
    /// range (or exactly 0,0, which is what a missing value looks like) are skipped.
    /// </summary>
    private static IEnumerable<MapMarker> ReadMapMarkers(IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("maps", out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray().Take(MapBlock.MaxMarkers))
        {
            if (item.ValueKind != JsonValueKind.Object || ReadText(item, "label") is not { } label
                || !item.TryGetProperty("lat", out var latValue) || !latValue.TryGetDouble(out var lat)
                || !item.TryGetProperty("lon", out var lonValue) || !lonValue.TryGetDouble(out var lon)
                || lat is < -90 or > 90 || lon is < -180 or > 180 || (lat == 0 && lon == 0))
            {
                continue;
            }

            int? zoom = item.TryGetProperty("zoom", out var zoomValue) && zoomValue.TryGetInt32(out var z)
                ? Math.Clamp(z, 3, 18)
                : null;
            yield return new MapMarker(label, lat, lon, ReadText(item, "address"), ReadText(item, "commentId"),
                ReadText(item, "userId"),
                item.TryGetProperty("approximate", out var approximate) && approximate.ValueKind == JsonValueKind.True, zoom);
        }
    }

    /// <summary>The <c>disqusBlockChoice</c> object of <c>show_results</c>; null when it was not given or has no user ID.</summary>
    private static DisqusBlockChoiceBlock? ReadDisqusBlockChoice(IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("disqusBlockChoice", out var value) || value.ValueKind != JsonValueKind.Object
            || !value.TryGetProperty("userId", out var userIdValue) || userIdValue.ValueKind != JsonValueKind.String)
        {
            return null;
        }

        var userId = userIdValue.GetString()?.Trim();
        return string.IsNullOrEmpty(userId) ? null : new DisqusBlockChoiceBlock(userId, DisqusBlockChoiceBlock.AllOptions);
    }

    /// <summary>
    /// The <c>userChoices</c> of <c>show_results</c>: each name with its candidate user IDs (trimmed, distinct, at most
    /// <see cref="UserChoiceBlock.MaxOptions"/>). Entries without a name or without an ID are skipped.
    /// </summary>
    private static IEnumerable<UserChoiceRequest> ReadUserChoices(IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("userChoices", out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object
                || !item.TryGetProperty("query", out var queryValue) || queryValue.ValueKind != JsonValueKind.String
                || queryValue.GetString()?.Trim() is not { Length: > 0 } query
                || !item.TryGetProperty("userIds", out var idsValue) || idsValue.ValueKind != JsonValueKind.Array)
            {
                continue;
            }

            var userIds = idsValue.EnumerateArray()
                .Select(ReadScalar)
                .OfType<string>()
                .Distinct(StringComparer.Ordinal)
                .Take(UserChoiceBlock.MaxOptions)
                .ToList();
            if (userIds.Count > 0)
            {
                yield return new UserChoiceRequest(query, userIds);
            }
        }
    }

    private static IEnumerable<HeatmapBlock> ReadHeatmaps(IReadOnlyDictionary<string, JsonElement> input)
    {
        if (!input.TryGetValue("heatmaps", out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray().Take(10))
        {
            if (item.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            var userId = ReadText(item, "userId");
            var label = ReadText(item, "label");
            // Exactly one of the two: a user's heatmap or a label's merged heatmap.
            if ((userId is null) != (label is null))
            {
                yield return new HeatmapBlock(userId, label);
            }
        }
    }

    private static bool IsTrue(IReadOnlyDictionary<string, JsonElement> input, string name) =>
        input.TryGetValue(name, out var value) && value.ValueKind == JsonValueKind.True;

    /// <summary>
    /// Builds the block from the <c>build_comment_search</c> or <c>build_regoring_search</c> arguments Claude gave, validated and normalised with the
    /// same <see cref="CommentTextQuery"/> rules as the MCP server and the API (IDs trimmed and distinct, limit
    /// 1-100, default 20). Null, with <paramref name="error"/>, when the arguments are invalid.
    /// </summary>
    private static CommentSearchBlock? ReadSearchCriteria(IReadOnlyDictionary<string, JsonElement> input,
        out string? error)
    {
        List<string> List(string name) => input.TryGetValue(name, out var array) &&
                                          array.ValueKind == JsonValueKind.Array
            ? CommentSearchCriteria.CleanIds(array.EnumerateArray()
                .Where(item => item.ValueKind is JsonValueKind.String or JsonValueKind.Number)
                .Select(item => item.ToString()), max: 20)
            : [];

        var userIds = List("userIds");
        var forumIds = List("forumIds");
        CommentTextQuery? textQuery = null;
        error = null;
        if (input.TryGetValue("query", out var queryValue) && queryValue.ValueKind != JsonValueKind.Null)
        {
            CommentTextQueryNode? node;
            try
            {
                node = queryValue.Deserialize<CommentTextQueryNode>();
            }
            catch (JsonException)
            {
                node = null;
            }

            if (node is null)
            {
                error = "query must be an object with exactly one of contains, not, and, or.";
                return null;
            }

            // The same rules as the API and the MCP server; an empty query ({} or an empty and / or) is no condition.
            if (!CommentSearchCriteria.TryResolveQuery(node, otherTextsGiven: false,
                    userIds.Count > 0 || forumIds.Count > 0, out textQuery, out error))
            {
                return null;
            }
        }

        // Without any criterion the client lists the newest comments of all forums.

        var limit = input.TryGetValue("limit", out var limitValue) && limitValue.TryGetInt32(out var parsed)
            ? Math.Clamp(parsed, 1, 100)
            : 20;
        return new CommentSearchBlock(textQuery?.Normalized, userIds, forumIds, limit);
    }

    private static string DescribeSearch(CommentSearchBlock search)
    {
        List<string> parts = [];
        if (search.Query is not null && CommentTextQuery.TryCreate(search.Query, out var query, out _))
        {
            parts.Add($"text {query.Description}");
        }

        if (search.UserIds.Count > 0)
        {
            parts.Add($"users {string.Join(", ", search.UserIds)}");
        }

        if (search.ForumIds.Count > 0)
        {
            parts.Add($"forums {string.Join(", ", search.ForumIds)}");
        }

        if (parts.Count == 0)
        {
            parts.Add("all forums, no text condition");
        }

        parts.Add($"newest {search.Limit} first");
        return string.Join("; ", parts);
    }

    private static string? ReadText(JsonElement item, string name) =>
        item.TryGetProperty(name, out var value) && value.ValueKind is JsonValueKind.String or JsonValueKind.Number &&
        value.ToString().Trim() is { Length: > 0 } text
            ? text
            : null;

    /// <summary>
    /// MCP tools Claude does not get, because the client does that work: for a word cloud the chat returns a
    /// <see cref="WordCloudBlock"/> and the UI builds the cloud itself. Comments are listed and searched only through
    /// <c>build_comment_search</c>, which returns a <see cref="CommentSearchBlock"/> unless Claude sets
    /// <c>process</c> because the user asked it to work with the comments.
    /// </summary>
    private static readonly IReadOnlySet<string> ClientSideTools = new HashSet<string>(StringComparer.Ordinal)
    {
        "get_word_cloud",
        "get_word_cloud_window",
        "search_comments",
        "get_last_comments",
        "get_user_comments",
        "search_regorings",
        "get_last_regorings",
        "get_user_regorings",
        // The chat geocodes comment places itself, inside locate_places.
        "geocode_places"
    };

    private static BetaTool LocatePlacesTool { get; } = new()
    {
        Name = PlaceLocator.ToolName,
        Description =
            "Find the places named in the comments of one forum and put them on the map, in one call (háromszögelés, " +
            "triangulation, geolocation). Use it when the user asks for háromszögelés, geolocation (geolokáció, geolocate, " +
            "helymeghatározás) or the same under another name, or to process the comments of a forum for places. " +
            "Besides addresses and settlements it finds monuments, sights and other well-known places. The server reads the comments, " +
            "extracts and geocodes the places, and attaches a marker for each with its comment and author; you do not get " +
            "the comments or the coordinates, and you must not call show_results with maps or geocode for them. The result " +
            "is only the number of comments read, the number of places located and the places not found. Use geocode_place " +
            "for a place the user asks about directly.",
        InputSchema = InputSchema.FromRawUnchecked(new Dictionary<string, JsonElement>
        {
            ["type"] = JsonSerializer.SerializeToElement("object"),
            ["properties"] = JsonSerializer.SerializeToElement(new Dictionary<string, object>
            {
                ["forumId"] = new { type = "string", description = "Disqus forum ID (short name, for example preshaz-1); search_forums finds it from a name." },
                ["lastHours"] = new { type = "number", description = "Read the comments of the last this many hours (at most 744). Omit for the newest comments (see limit)." },
                ["lastThread"] = new { type = "boolean", description = "True to read the newest thread of the forum instead of a period." },
                ["limit"] = new { type = "integer", minimum = 1, maximum = 400, description = "Maximum number of comments to read, newest first (default 50 without lastHours)." }
            }),
            ["required"] = JsonSerializer.SerializeToElement(new[] { "forumId" }),
            ["additionalProperties"] = JsonSerializer.SerializeToElement(false)
        })
    };

    private static BetaTool ShowResultsTool { get; } = new()
    {
        Name = ShowResultsToolName,
        Description =
            "Attach users, comments and threads to your answer, and the user pictures, cadre sheets, word clouds " +
            "heatmaps and forum activity graphs the user asked for, and the maps of places (from geocode_place), and the backfill and Disqus block choices, and the user choices when it is unclear which user is meant. (Comment lists and searches are not attached here: use " +
            BuildCommentSearchToolName + " for them, and " + BuildRegoringSearchToolName + " for regorings.) The client shows users, comments and threads next to your text with " +
            "all their details (names, status, comment text and images, thread title and link). It loads and shows " +
            "user pictures, cadre sheets, word clouds, heatmaps and forum activity graphs itself from the parameters you give; you do not " +
            "see them. Call it once, when you know all the IDs, with the IDs of the entities your answer is about, " +
            "most relevant first; when you can, call it in the same step as your last other tool calls (for " +
            "example format_date), then write the final answer. Skip it when the answer is not about specific " +
            "users, comments or threads and none of the others was asked for.",
        InputSchema = InputSchema.FromRawUnchecked(new Dictionary<string, JsonElement>
        {
            ["type"] = JsonSerializer.SerializeToElement("object"),
            ["properties"] = JsonSerializer.SerializeToElement(new Dictionary<string, object>
            {
                ["userIds"] = IdArray("Disqus user IDs (UserId / AuthorUserId)."),
                ["commentIds"] = IdArray("Disqus comment IDs (DisqusId of comments)."),
                ["threadIds"] = IdArray("Disqus thread IDs (ThreadId)."),
                ["userImages"] = new
                {
                    type = "array",
                    maxItems = 10,
                    description =
                        "A user's last pictures (képek: images and GIFs they posted), one entry per user the user " +
                        "asked about. The client loads and shows them; you do not see them, so do not describe them.",
                    items = new
                    {
                        type = "object",
                        properties = new Dictionary<string, object>
                        {
                            ["userId"] = new { type = "string", description = "Disqus user ID. Find it with search_users when only a name is known." },
                            ["limit"] = new { type = "integer", minimum = 1, maximum = 200, description = $"How many of the last pictures. Omit when the user named no number; the default is {DefaultUserImagesLimit}." },
                            ["kind"] = new { type = "string", @enum = new[] { "all", "static", "animated" }, description = "all (default), static (still images only) or animated (GIFs only)." },
                            ["forumId"] = new { type = "string", description = "Only pictures posted in this Disqus forum ID. Omit for all forums." }
                        },
                        required = new[] { "userId" },
                        additionalProperties = false
                    }
                },
                ["cadreSheetUserIds"] = IdArray(
                    "Disqus user IDs whose cadre sheet (káderlap: the user's full profile page) the user asked " +
                    "for. The client opens it. Find the ID with search_users first when only a name is known."),
                ["wordClouds"] = new
                {
                    type = "array",
                    maxItems = 10,
                    description =
                        "Word clouds (szófelhő) the user asked for, one per user. The client builds and shows the " +
                        "cloud from these parameters; you do not see the words, so do not describe them.",
                    items = new
                    {
                        type = "object",
                        properties = new Dictionary<string, object>
                        {
                            ["userId"] = new { type = "string", description = "Disqus user ID. Find it with search_users when only a name is known." },
                            ["days"] = new { type = "integer", minimum = 1, maximum = 365, description = "Look back this many days from now. Omit when the user did not name a period; the client then uses its default." },
                            ["hungarianStem"] = new { type = "boolean", description = "Merge inflected Hungarian word forms (default true). Set false only when the user asks for exact word forms." }
                        },
                        required = new[] { "userId" },
                        additionalProperties = false
                    }
                },
                ["slidingWordClouds"] = new
                {
                    type = "array",
                    maxItems = 10,
                    description =
                        "Sliding-window word clouds (csúszóablakos szófelhő) the user asked for: a cloud of the " +
                        "last few days that the user can slide back in time, up to a year. Use it instead of " +
                        "wordClouds when the user wants to slide, scroll or compare the cloud over time. The " +
                        "client loads and shows it; you do not see the words, so do not describe them.",
                    items = new
                    {
                        type = "object",
                        properties = new Dictionary<string, object>
                        {
                            ["userId"] = new { type = "string", description = "Disqus user ID. Find it with search_users when only a name is known." },
                            ["days"] = new { type = "integer", minimum = 1, maximum = 365, description = "Window length in days. Omit when the user named none; the client then uses 5." },
                            ["maxOffsetDays"] = new { type = "integer", minimum = 0, maximum = 364, description = "How many days back the window may slide (days + maxOffsetDays is at most 365). Omit for the most possible." },
                            ["hungarianStem"] = new { type = "boolean", description = "Merge inflected Hungarian word forms (default true). Set false only when the user asks for exact word forms." }
                        },
                        required = new[] { "userId" },
                        additionalProperties = false
                    }
                },
                ["forumActivities"] = new
                {
                    type = "array",
                    maxItems = 10,
                    description =
                        "Forum activity graphs (a fórum aktivitási gráfja: who voted for and replied to whom in the forum over the last days) " +
                        "the user asked to draw or visualise, one per forum. The client loads and draws the graph " +
                        "from these parameters; you do not see the data, so do not describe it.",
                    items = new
                    {
                        type = "object",
                        properties = new Dictionary<string, object>
                        {
                            ["forumId"] = new { type = "string", description = "Disqus forum ID of an active forum, for example preshaz-1. Find it with search_forums when only a name is known." },
                            ["days"] = new { type = "integer", minimum = 1, maximum = MaxForumActivityDays, description = "Whole days back from now (1-7). Omit when the user named no period; the client then shows 1 day." }
                        },
                        required = new[] { "forumId" },
                        additionalProperties = false
                    }
                },
                ["heatmaps"] = new
                {
                    type = "array",
                    maxItems = 10,
                    description =
                        "Activity heatmaps (hőtérkép: when someone comments, by hour of the week) the user asked " +
                        "for. Give exactly one of userId (a user's heatmap) or label (the merged heatmap of all " +
                        "users with that label, the Label of get_user_details). The client loads and shows it; you " +
                        "do not see the data, so do not describe it.",
                    items = new
                    {
                        type = "object",
                        properties = new Dictionary<string, object>
                        {
                            ["userId"] = new { type = "string", description = "Disqus user ID. Find it with search_users when only a name is known." },
                            ["label"] = new { type = "string", description = "User label, exactly as get_user_details returns it." }
                        },
                        additionalProperties = false
                    }
                },
                ["backfillChoice"] = new
                {
                    type = "object",
                    description =
                        "Ask the user which backfill to start (comments or users), when they asked for a backfill " +
                        "without saying which. The client shows the choice and sends the answer as the next message; " +
                        "nothing is started now. Do not use it when the kind is clear: then call " +
                        "start_comment_backfill or start_user_backfill.",
                    properties = new Dictionary<string, object>
                    {
                        ["hours"] = new { type = "integer", minimum = 1, maximum = MaxBackfillHours, description = "The hours the user named. Omit when none was named; the client then asks for it too." }
                    },
                    additionalProperties = false
                },
                ["userChoices"] = new
                {
                    type = "array",
                    maxItems = 5,
                    description =
                        "Ask the user which user they meant, when a name matched several users (search_users) and " +
                        "you cannot tell which one is meant: no exact match, or several exact matches. One entry per " +
                        "ambiguous name. The client loads and shows the candidates and sends the choice as the next " +
                        "message, as \"displayName / username\"; then carry on with the original question for that " +
                        "user. Do nothing else with the name in this turn, and do not list the candidates in the text. " +
                        "Do not use it when one user is clearly meant.",
                    items = new
                    {
                        type = "object",
                        properties = new Dictionary<string, object>
                        {
                            ["query"] = new { type = "string", description = "The name the user wrote, in its dictionary form (Jinks-et → Jinks)." },
                            ["userIds"] = new
                            {
                                type = "array",
                                items = new { type = "string" },
                                minItems = 2,
                                maxItems = UserChoiceBlock.MaxOptions,
                                description = "Disqus user IDs of the candidates from search_users, most likely first."
                            }
                        },
                        required = new[] { "query", "userIds" },
                        additionalProperties = false
                    }
                },
                ["maps"] = new
                {
                    type = "array",
                    maxItems = MapBlock.MaxMarkers,
                    description =
                        "Places to show on a map (térkép), with the coordinates geocode_place returned: when the user asks where " +
                        "a place is (\"Hol van Sal Rei?\", \"Hol van a Beller Imre utca Budapesten?\"), always; and when the comments " +
                        "you were asked to analyse mention a place where someone was or is. One entry per place. " +
                        "The client draws the map; never invent or estimate coordinates: only use lat and lon from geocode_place.",
                    items = new
                    {
                        type = "object",
                        properties = new Dictionary<string, object>
                        {
                            ["label"] = new { type = "string", description = "Short name of the place, for example \"Bakács tér\"." },
                            ["lat"] = new { type = "number", minimum = -90, maximum = 90, description = "Latitude from geocode_place." },
                            ["lon"] = new { type = "number", minimum = -180, maximum = 180, description = "Longitude from geocode_place." },
                            ["address"] = new { type = "string", description = "Leave it out: the server fills it from the geocoding call." },
                            ["commentId"] = new { type = "string", description = "Disqus ID of the comment that mentions the place, the same you gave to the geocoding call. Always give it for a place from a comment (the server takes the author from it); omit only when the user asked about the place directly." },
                            ["userId"] = new { type = "string", description = "Leave it out: the server takes the author from the comment." },
                            ["approximate"] = new { type = "boolean", description = "True when the place is only an approximation: a vague area or direction (\"Szaharától délre\") shown by the nearest named region. Omit for an exact place." },
                            ["zoom"] = new { type = "integer", minimum = 3, maximum = 18, description = "Suggested zoom: 5 country, 10 city, 14 district, 17 street or square. Optional." }
                        },
                        required = new[] { "label", "lat", "lon" },
                        additionalProperties = false
                    }
                },
                ["disqusBlockChoice"] = new
                {
                    type = "object",
                    description =
                        "Ask the user which Disqus block type to apply to a user, when they asked to block the user " +
                        "without saying the type (SMALL = 1 day, MEDIUM = 1 week, LARGE = 1 month, MEGA = indefinite). " +
                        "This is the ONLY way the client receives the choice: a text question alone shows nothing, so always " +
                        "call show_results with this field when the type is missing. " +
                        "The client shows the choice and sends the answer as the next message; nothing is blocked now. " +
                        "Do not use it when the type is clear: then call set_disqus_block.",
                    properties = new Dictionary<string, object>
                    {
                        ["userId"] = new { type = "string", description = "Disqus user ID of the user to block." }
                    },
                    required = new[] { "userId" },
                    additionalProperties = false
                }
            }),
            ["additionalProperties"] = JsonSerializer.SerializeToElement(false)
        })
    };

    private static object IdArray(string description) => new
    {
        type = "array",
        items = new { type = "string" },
        maxItems = 20,
        description
    };

    private static string SystemPrompt(string chatPrompt, string? mcpInstructions) =>
        string.IsNullOrWhiteSpace(mcpInstructions)
            ? chatPrompt
            : $"""
              {chatPrompt.TrimEnd()}

              Az eszközökről:
              {mcpInstructions}
              """;
}
