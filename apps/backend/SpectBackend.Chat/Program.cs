using System.Text.Json;
using System.Text.Json.Serialization;
using Anthropic;
using Anthropic.Exceptions;
using MongoDB.Driver;
using SpectBackend.Chat;
using SpectBackend.Chat.Conversations;
using SpectBackend.Chat.Mcp;
using SpectBackend.Chat.Responses;

var builder = WebApplication.CreateBuilder(args);

if (Environment.GetEnvironmentVariable("ASPNETCORE_URLS") is null)
{
    builder.WebHost.UseUrls("http://localhost:5040");
}

var spectApiUrl = builder.Configuration["SPECT_API_URL"] ?? "http://localhost:5003";

var jsonOptions = ChatJson.Options;
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    options.SerializerOptions.MaxDepth = 512;
    options.SerializerOptions.TypeInfoResolver = jsonOptions.TypeInfoResolver;
});

// Reads ANTHROPIC_API_KEY (or another configured Anthropic credential) from the environment.
builder.Services.AddSingleton(_ => new AnthropicClient());
builder.Services.AddSingleton<SpectMcpTools>();
builder.Services.AddSingleton<ConversationRepository>();
builder.Services.AddSingleton<ConversationStore>();
builder.Services.AddSingleton<ConversationSummarizer>();
builder.Services.AddSingleton<PlaceLocator>();
builder.Services.AddHttpClient<EntityResolver>(client =>
{
    client.BaseAddress = new Uri(spectApiUrl.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(30);
});
builder.Services.AddSingleton<ChatOptions>();
builder.Services.AddTransient<ChatService>();

var app = builder.Build();

// The Claude endpoint is the first thing to check when calls fail (for example 405 from a gateway root URL).
var chatOptions = app.Services.GetRequiredService<ChatOptions>();
app.Logger.LogInformation("Claude endpoint {BaseUrl}, model {Model}, max tokens {MaxTokens}, effort {Effort}",
    Environment.GetEnvironmentVariable("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com (default)",
    chatOptions.Model, chatOptions.MaxTokens, chatOptions.Effort);

// Streams the answer as server-sent events (conversation, text, tool, then done or error) when the client accepts
// text/event-stream; otherwise waits and returns the ChatResponse as JSON.
app.MapPost("/api/chat", async (ChatRequest request, HttpContext context, ChatService chat,
    ILogger<ChatService> logger) =>
{
    if (string.IsNullOrWhiteSpace(request.Message))
    {
        return Results.BadRequest(new { error = "message must not be empty." });
    }

    var cancellationToken = context.RequestAborted;
    var streaming = context.Request.Headers.Accept.Any(value =>
        value?.Contains("text/event-stream", StringComparison.OrdinalIgnoreCase) == true);
    if (!streaming)
    {
        try
        {
            return Results.Json(await chat.RunTurnAsync(request, (_, _) => Task.CompletedTask, cancellationToken),
                jsonOptions);
        }
        catch (InvalidEditException exception)
        {
            return Results.BadRequest(new { error = exception.Message });
        }
        catch (Exception exception) when (ErrorMessage(exception) is { } message)
        {
            logger.LogError(exception, "Chat turn failed");
            return Results.Json(new { error = message }, jsonOptions, statusCode: StatusCodes.Status502BadGateway);
        }
    }

    context.Response.Headers.ContentType = "text/event-stream";
    context.Response.Headers.CacheControl = "no-cache";
    var writeLock = new SemaphoreSlim(1, 1);

    async Task Emit(string eventName, object payload)
    {
        // Tool calls run in parallel, so serialise the writes.
        await writeLock.WaitAsync(cancellationToken);
        try
        {
            var data = JsonSerializer.Serialize(payload, payload.GetType(), jsonOptions);
            await context.Response.WriteAsync($"event: {eventName}\ndata: {data}\n\n", cancellationToken);
            await context.Response.Body.FlushAsync(cancellationToken);
        }
        finally
        {
            writeLock.Release();
        }
    }

    try
    {
        var response = await chat.RunTurnAsync(request, Emit, cancellationToken);
        await Emit(ChatEvents.Done, response);
    }
    catch (Exception exception) when (ErrorMessage(exception) is { } message)
    {
        logger.LogError(exception, "Chat turn failed");
        await Emit(ChatEvents.Error, new ChatEvents.ErrorEvent(message));
    }

    return Results.Empty;
});

// Stored conversations, most recently used first. Page with before = the lastUsedAt of the last one shown.
app.MapGet("/api/chat/conversations", async (int? limit, DateTimeOffset? before, ConversationRepository repository,
    CancellationToken cancellationToken) =>
{
    var conversations = await repository.ListAsync(Math.Clamp(limit ?? 50, 1, 200), before?.UtcDateTime,
        cancellationToken);
    return Results.Json(conversations.Select(ConversationSummaryDto.From), jsonOptions);
});

// One conversation with its turns: each question and the ChatResponse it got, to show the conversation again.
app.MapGet("/api/chat/conversations/{conversationId}", async (string conversationId,
    ConversationRepository repository, CancellationToken cancellationToken) =>
{
    if (await repository.GetAsync(conversationId, cancellationToken) is not { } conversation)
    {
        return Results.NotFound();
    }

    var turns = await repository.GetTurnsAsync(conversationId, cancellationToken);
    return Results.Json(new ConversationDto(ConversationSummaryDto.From(conversation),
        turns.Select(ConversationTurnDto.From).ToList()), jsonOptions);
});

async Task<IResult> DeleteConversation(string conversationId, ConversationStore store,
    CancellationToken cancellationToken) =>
    await store.RemoveAsync(conversationId, cancellationToken) ? Results.NoContent() : Results.NotFound();

app.MapDelete("/api/chat/conversations/{conversationId}", DeleteConversation);
// The original route, kept for existing clients.
app.MapDelete("/api/chat/{conversationId}", DeleteConversation);

// Slash commands: the prompts of the MCP server (for example /user), for the UI's "/" menu.
app.MapGet("/api/chat/prompts", async (SpectMcpTools mcp, CancellationToken cancellationToken) =>
{
    var prompts = await mcp.ListPromptsAsync(cancellationToken);
    return Results.Json(prompts.Select(prompt => new
    {
        name = prompt.Name,
        title = prompt.Title,
        description = prompt.Description,
        arguments = (prompt.Arguments ?? []).Select(argument => new
        {
            name = argument.Name,
            description = argument.Description,
            required = argument.Required ?? false
        })
    }), jsonOptions);
});

// "@" mentions of the /user command: users matching the typed name, as spect://users/{userId} resources.
app.MapGet("/api/chat/mentions/users", async (string? q, int? limit, SpectMcpTools mcp,
    CancellationToken cancellationToken) =>
{
    if (string.IsNullOrWhiteSpace(q))
    {
        return Results.Json(Array.Empty<UserMention>(), jsonOptions);
    }

    try
    {
        var mentions = await mcp.SearchUserMentionsAsync(q.Trim(), Math.Clamp(limit ?? 10, 1, 50), cancellationToken);
        return Results.Json(mentions, jsonOptions);
    }
    catch (ModelContextProtocol.McpException exception)
    {
        return Results.Json(new { error = exception.Message }, jsonOptions,
            statusCode: StatusCodes.Status502BadGateway);
    }
});

// "@" mentions of the /forum command: active forums matching the typed name (all of them for an empty text), as
// spect://forums/{forumId} resources.
app.MapGet("/api/chat/mentions/forums", async (string? q, int? limit, SpectMcpTools mcp,
    CancellationToken cancellationToken) =>
{
    try
    {
        var mentions = await mcp.SearchForumMentionsAsync(q, Math.Clamp(limit ?? 20, 1, 50), cancellationToken);
        return Results.Json(mentions, jsonOptions);
    }
    catch (ModelContextProtocol.McpException exception)
    {
        return Results.Json(new { error = exception.Message }, jsonOptions,
            statusCode: StatusCodes.Status502BadGateway);
    }
});

app.MapGet("/health/ready", () => Results.Ok("ready"));

await app.RunAsync();
return;

// Messages for the client; null lets cancellations and unexpected errors propagate.
static string? ErrorMessage(Exception exception) => exception switch
{
    OperationCanceledException => null,
    InvalidEditException edit => edit.Message,
    AnthropicRateLimitException => "Claude is rate limited right now. Try again in a minute.",
    Anthropic5xxException => "Claude is temporarily unavailable. Try again shortly.",
    AnthropicApiException api => $"The Claude API rejected the request: {api.Message}",
    HttpRequestException => "A backend service (Claude API, MCP server or Spect API) could not be reached.",
    MongoException or TimeoutException => "The conversation store (MongoDB) could not be reached.",
    // A slash command whose MCP prompt is unknown or got a bad argument.
    ModelContextProtocol.McpException mcp => $"The command could not be run: {mcp.Message}",
    _ => null
};
