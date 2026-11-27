using System.Text.Json;
using System.Text.Json.Serialization;
using ModelContextProtocol;
using SpectBackend.Mcp.Clients;
using SpectBackend.Mcp.Media;

var builder = WebApplication.CreateBuilder(args);

if (Environment.GetEnvironmentVariable("ASPNETCORE_URLS") is null)
{
    builder.WebHost.UseUrls("http://localhost:5030");
}

var spectApiUrl = Environment.GetEnvironmentVariable("SPECT_API_URL") ?? "http://localhost:5003";
var userWorkerUrl = Environment.GetEnvironmentVariable("USER_WORKER_URL") ?? "http://localhost:6525";

builder.Services.AddHttpClient<SpectApiClient>(client =>
{
    client.BaseAddress = new Uri(spectApiUrl.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(60);
});
builder.Services.AddHttpClient<UserWorkerApiClient>(client =>
{
    client.BaseAddress = new Uri(userWorkerUrl.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(30);
});

builder.Services.AddSingleton(MediaThumbnailStore.FromEnvironment());

// The SDK omits null properties by default, but the generated output schemas list every record property as
// required, so nulls must be written explicitly for clients to validate the results.
var toolSerializerOptions = new JsonSerializerOptions(McpJsonUtilities.DefaultOptions)
{
    DefaultIgnoreCondition = JsonIgnoreCondition.Never
};

builder.Services.AddMcpServer(options =>
    {
        options.ServerInstructions =
            "Read-only access to SPECT, a Disqus comment archive. " +
            "Tools need Disqus user IDs: use search_users to turn a name into an ID, and take comment IDs from the DisqusId of returned comments. " +
            "Thread tools (get_last_threads, search_threads, get_thread_comments, ...) work with thread IDs, which are the ThreadId of returned threads and comments. " +
            "Forum IDs (ForumId of comments and threads) can be resolved to names with get_watched_forums. " +
            "Use get_recent_user_activity for the most recently active users. The prompts last_active_users and last_active_threads give ready-made workflows for activity reports. " +
            "Use search_comments to find comments by text and/or author, and get_last_regorings / get_user_regorings for regorings (comments mentioning the regor keywords). " +
            "Comments with ImageCount above zero have pictures; get_comment_images returns their thumbnails only. " +
            "get_user_images lists the pictures a user posted most recently (details only, no image data), and get_forum_threads the newest threads of one forum. " +
            "When a user has a custom name it takes priority and must be used as the user's name; the Disqus display name is not a former name. " +
            "Time windows are limited to 31 days; pass either lastHours or from/to, not both. Timestamps are ISO 8601; use format_date to show them to the user in the language of the prompt.";
    })
    .WithHttpTransport(options => options.Stateless = true)
    .WithToolsFromAssembly(serializerOptions: toolSerializerOptions)
    .WithPromptsFromAssembly();

var app = builder.Build();
app.MapMcp("/mcp");
app.MapGet("/health/ready", () => Results.Ok("ready"));

await app.RunAsync();
