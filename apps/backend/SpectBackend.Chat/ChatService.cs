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
            var (mcpTools, instructions) = await mcp.GetToolsAsync(ClientSideTools, cancellationToken);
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

            var (users, comments, threads, media) =
                await entityResolver.ResolveAsync(selection, conversation.Known, cancellationToken);
            var cadreSheets = selection.CadreSheetUserIds.Select(userId => new CadreSheetBlock(userId)).ToList();
            conversation.LastUsed = DateTimeOffset.UtcNow;
            return new ChatResponse(conversation.Id, text.ToString(), users, comments, threads, media, cadreSheets,
                selection.WordClouds, stopReason);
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
        if (toolUse.Name == ShowResultsToolName)
        {
            lock (selection)
            {
                selection.Add(ReadIds(toolUse.Input, "userIds"), ReadIds(toolUse.Input, "commentIds"),
                    ReadIds(toolUse.Input, "threadIds"), ReadIds(toolUse.Input, "mediaNames"),
                    ReadIds(toolUse.Input, "cadreSheetUserIds"));
                selection.AddWordClouds(ReadWordClouds(toolUse.Input));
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
                lock (conversation.Known)
                {
                    EntityExtractor.Collect(structured, conversation.Known);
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

    /// <summary>
    /// MCP tools Claude does not get, because the client does that work: for a word cloud the chat returns a
    /// <see cref="WordCloudBlock"/> and the UI builds the cloud itself.
    /// </summary>
    private static readonly IReadOnlySet<string> ClientSideTools = new HashSet<string>(StringComparer.Ordinal)
    {
        "get_word_cloud"
    };

    private static BetaTool ShowResultsTool { get; } = new()
    {
        Name = ShowResultsToolName,
        Description =
            "Attach users, comments, threads, pictures, cadre sheets and word clouds to your answer. The client " +
            "shows each one next to your text with all its details (names, status, comment text and images, thread " +
            "title and link), and shows pictures as a gallery. It is the only way to show the user a picture: the " +
            "pictures of get_user_images cannot be seen by you, but the client loads them by media name. The " +
            "client also builds cadre sheets and word clouds itself from the parameters you give. Call it once, " +
            "just before writing your final answer, with the IDs of the entities your answer is about, most " +
            "relevant first. Skip it when the answer is not about specific users, comments, threads or pictures " +
            "and no cadre sheet or word cloud was asked for.",
        InputSchema = InputSchema.FromRawUnchecked(new Dictionary<string, JsonElement>
        {
            ["type"] = JsonSerializer.SerializeToElement("object"),
            ["properties"] = JsonSerializer.SerializeToElement(new Dictionary<string, object>
            {
                ["userIds"] = IdArray("Disqus user IDs (UserId / AuthorUserId)."),
                ["commentIds"] = IdArray("Disqus comment IDs (DisqusId of comments)."),
                ["threadIds"] = IdArray("Disqus thread IDs (ThreadId)."),
                ["mediaNames"] = IdArray("Picture media names (Name of get_user_images results)."),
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
