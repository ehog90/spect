using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;
using Anthropic;
using Anthropic.Exceptions;
using MongoDB.Bson;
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

// Same JSON as the Spect API (camelCase, enums as strings), minus Mongo ObjectIds, which mean nothing to clients.
var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web)
{
    Converters = { new JsonStringEnumConverter() },
    MaxDepth = 512,
    TypeInfoResolver = new DefaultJsonTypeInfoResolver
    {
        Modifiers =
        {
            typeInfo =>
            {
                foreach (var property in typeInfo.Properties.Where(p => p.PropertyType == typeof(ObjectId)).ToList())
                {
                    typeInfo.Properties.Remove(property);
                }
            }
        }
    }
};
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    options.SerializerOptions.MaxDepth = 512;
    options.SerializerOptions.TypeInfoResolver = jsonOptions.TypeInfoResolver;
});

// Reads ANTHROPIC_API_KEY (or another configured Anthropic credential) from the environment.
builder.Services.AddSingleton(_ => new AnthropicClient());
builder.Services.AddSingleton<SpectMcpTools>();
builder.Services.AddSingleton<ConversationStore>();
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

app.MapDelete("/api/chat/{conversationId}", (string conversationId, ConversationStore store) =>
    store.Remove(conversationId) ? Results.NoContent() : Results.NotFound());

app.MapGet("/health/ready", () => Results.Ok("ready"));

await app.RunAsync();
return;

// Messages for the client; null lets cancellations and unexpected errors propagate.
static string? ErrorMessage(Exception exception) => exception switch
{
    OperationCanceledException => null,
    AnthropicRateLimitException => "Claude is rate limited right now. Try again in a minute.",
    Anthropic5xxException => "Claude is temporarily unavailable. Try again shortly.",
    AnthropicApiException api => $"The Claude API rejected the request: {api.Message}",
    HttpRequestException => "A backend service (Claude API, MCP server or Spect API) could not be reached.",
    _ => null
};
