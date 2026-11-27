using System.Text;
using System.Text.Json;
using Anthropic;
using Anthropic.Models.Beta;
using Anthropic.Models.Beta.Messages;
using ModelContextProtocol.Protocol;
using SpectBackend.Chat.Conversations;
using SpectBackend.Chat.Mcp;
using SpectBackend.Chat.Responses;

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
    ChatOptions options,
    ILogger<ChatService> logger)
{
    private const int MaxModelCalls = 25;
    private const string ShowResultsToolName = "show_results";

    public async Task<ChatResponse> RunTurnAsync(ChatRequest request, EmitEvent emit,
        CancellationToken cancellationToken)
    {
        var conversation = conversations.GetOrCreate(request.ConversationId);
        await conversation.Lock.WaitAsync(cancellationToken);
        var historyLength = conversation.Messages.Count;
        try
        {
            await emit(ChatEvents.Conversation, new ChatEvents.ConversationEvent(conversation.Id));
            var (mcpTools, instructions) = await mcp.GetToolsAsync(cancellationToken);
            List<BetaToolUnion> tools = [.. mcpTools, ShowResultsTool];
            List<BetaTextBlockParam> system = [new() { Text = SystemPrompt(options.SystemPrompt, instructions) }];

            conversation.Messages.Add(new BetaUserMessageParam { Content = request.Message });
            var selection = new EntitySelection();
            var text = new StringBuilder();
            string? stopReason = null;

            for (var call = 0; call < MaxModelCalls; call++)
            {
                var parameters = new MessageCreateParams
                {
                    Model = options.Model,
                    MaxTokens = options.MaxTokens,
                    System = system,
                    Tools = tools,
                    Messages = [.. conversation.Messages],
                    // Thinking is always on for Claude Opus 5.5; effort is the depth control.
                    OutputConfig = BetaOutputConfig.FromRawUnchecked(new Dictionary<string, JsonElement>
                    {
                        ["effort"] = JsonSerializer.SerializeToElement(options.Effort)
                    }),
                    // Caches tools + system prompt + history up to the last message.
                    CacheControl = new BetaCacheControlEphemeral()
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

                var message = await StreamAsync(parameters, text, emit, cancellationToken);

                conversation.Messages.Add(new BetaAssistantMessageParam
                {
                    Content = ToParams(message.Content)
                });
                stopReason = message.StopReason?.Raw();
                if (stopReason != "tool_use")
                {
                    break;
                }

                var toolUses = message.Content
                    .Select(block => block.TryPickToolUse(out var toolUse) ? toolUse : null)
                    .OfType<BetaToolUseBlock>()
                    .ToList();
                // All results of one assistant message go back in a single user message.
                var results = await Task.WhenAll(toolUses.Select(toolUse =>
                    RunToolAsync(toolUse, conversation, selection, emit, cancellationToken)));
                conversation.Messages.Add(new BetaUserMessageParam
                {
                    Content = results.Select(result => (BetaContentBlockParam)result).ToList()
                });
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

            var (users, comments, threads) =
                await entityResolver.ResolveAsync(selection, conversation.KnownThreads, cancellationToken);
            conversation.LastUsed = DateTimeOffset.UtcNow;
            return new ChatResponse(conversation.Id, text.ToString(), users, comments, threads, stopReason);
        }
        catch
        {
            // Never keep a half-finished turn (for example a tool_use without its result): the next request would
            // be rejected.
            conversation.Messages.RemoveRange(historyLength, conversation.Messages.Count - historyLength);
            throw;
        }
        finally
        {
            conversation.Lock.Release();
        }
    }

    private Task<BetaMessage> StreamAsync(MessageCreateParams parameters, StringBuilder text, EmitEvent emit,
        CancellationToken cancellationToken) =>
        // The SDK builds the final message; text deltas are forwarded to the client on the way through.
        ForwardText(anthropic.Beta.Messages.CreateStreaming(parameters, cancellationToken), text, emit).Aggregate();

    private static async IAsyncEnumerable<BetaRawMessageStreamEvent> ForwardText(
        IAsyncEnumerable<BetaRawMessageStreamEvent> stream, StringBuilder text, EmitEvent emit)
    {
        var separate = text.Length > 0;
        await foreach (var streamEvent in stream)
        {
            if (streamEvent.TryPickContentBlockDelta(out var blockDelta) &&
                blockDelta.Delta.TryPickText(out var textDelta))
            {
                var delta = separate ? "\n\n" + textDelta.Text : textDelta.Text;
                separate = false;
                text.Append(delta);
                await emit(ChatEvents.Text, new ChatEvents.TextEvent(delta));
            }

            yield return streamEvent;
        }
    }

    private async Task<BetaToolResultBlockParam> RunToolAsync(BetaToolUseBlock toolUse, Conversation conversation,
        EntitySelection selection, EmitEvent emit, CancellationToken cancellationToken)
    {
        if (toolUse.Name == ShowResultsToolName)
        {
            lock (selection)
            {
                selection.Add(ReadIds(toolUse.Input, "userIds"), ReadIds(toolUse.Input, "commentIds"),
                    ReadIds(toolUse.Input, "threadIds"));
            }

            return new BetaToolResultBlockParam
            {
                ToolUseID = toolUse.ID,
                Content = "Attached. The client shows them as cards next to your answer; now write the answer."
            };
        }

        await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name, "started"));
        try
        {
            var result = await mcp.CallAsync(toolUse.Name, toolUse.Input, cancellationToken);
            if (result.IsError != true && result.StructuredContent is { } structured)
            {
                lock (conversation.KnownThreads)
                {
                    ThreadExtractor.Collect(structured, conversation.KnownThreads);
                }
            }

            await emit(ChatEvents.ToolCall, new ChatEvents.ToolCallEvent(toolUse.ID, toolUse.Name,
                result.IsError == true ? "failed" : "succeeded"));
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

    private static BetaTool ShowResultsTool { get; } = new()
    {
        Name = ShowResultsToolName,
        Description =
            "Attach users, comments and threads to your answer. The client shows each one as a card next to your " +
            "text, with all its details (names, status, comment text and images, thread title and link). Call it " +
            "once, just before writing your final answer, with the IDs of the entities your answer is about, " +
            "most relevant first. Skip it when the answer is not about specific users, comments or threads.",
        InputSchema = InputSchema.FromRawUnchecked(new Dictionary<string, JsonElement>
        {
            ["type"] = JsonSerializer.SerializeToElement("object"),
            ["properties"] = JsonSerializer.SerializeToElement(new Dictionary<string, object>
            {
                ["userIds"] = IdArray("Disqus user IDs (UserId / AuthorUserId)."),
                ["commentIds"] = IdArray("Disqus comment IDs (DisqusId of comments)."),
                ["threadIds"] = IdArray("Disqus thread IDs (ThreadId).")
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
