using System.Text.Json;
using System.Text.Json.Serialization;
using ModelContextProtocol;
using SpectBackend.Interfaces;
using SpectBackend.Mcp.Clients;
using SpectBackend.Mcp.Media;
using SpectBackend.Mcp.Resources;
using SpectBackend.Services;
using SpectBackend.Utils;

var builder = WebApplication.CreateBuilder(args);

// Less log noise: one line per request from ASP.NET Core and the HTTP clients is too much (health checks, every
// outgoing call); warnings and errors still show. The MCP SDK (ModelContextProtocol) is not filtered: its
// information logs are the record of the MCP queries and must stay.
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
builder.Logging.AddFilter("System.Net.Http.HttpClient", LogLevel.Warning);

if (Environment.GetEnvironmentVariable("ASPNETCORE_URLS") is null)
{
    builder.WebHost.UseUrls("http://localhost:5030");
}

var userWorkerUrl = Environment.GetEnvironmentVariable("USER_WORKER_URL") ?? "http://localhost:6525";

// The same MongoDB data access as SpectBackend.Api (MONGO_HOST / MONGO_PORT / MONGO_*_POOL_* environment variables).
builder.Services.AddSingleton<IMongoDao, MongoDao>();
builder.Services.AddHttpClient<UserWorkerApiClient>(client =>
{
    client.BaseAddress = new Uri(userWorkerUrl.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(30);
});

var commentBrokerUrl = Environment.GetEnvironmentVariable("COMMENT_BROKER_URL") ?? "http://localhost:6700";
builder.Services.AddHttpClient<CommentBrokerApiClient>(client =>
{
    client.BaseAddress = new Uri(commentBrokerUrl.TrimEnd('/') + "/");
    client.Timeout = TimeSpan.FromSeconds(30);
});

// Pluggable geocoders with precedence (geocode_place, geocode_places): GEOCODERS is the comma-separated list in the
// order they are tried, photon,nominatim by default (Photon first; Nominatim when Photon fails or finds nothing).
// To add a geocoder, implement IGeocoder and add a case here.
var geocoderNames = (Environment.GetEnvironmentVariable("GEOCODERS") ?? "photon,nominatim")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    .Select(name => name.ToLowerInvariant()).Distinct().ToList();
if (geocoderNames.Count == 0)
{
    throw new InvalidOperationException("GEOCODERS is empty. Available: photon, nominatim.");
}

var geocoderTypes = new List<Type>();
foreach (var name in geocoderNames)
{
    switch (name)
    {
        case PhotonClient.GeocoderName:
            builder.Services.AddHttpClient<PhotonClient>(client =>
            {
                var photonUrl = Environment.GetEnvironmentVariable("PHOTON_URL") ?? "https://photon.komoot.io";
                client.BaseAddress = new Uri(photonUrl.TrimEnd('/') + "/");
                client.Timeout = TimeSpan.FromSeconds(15);
                client.DefaultRequestHeaders.UserAgent.ParseAdd("spect-backend-geocoder/1.0");
            });
            geocoderTypes.Add(typeof(PhotonClient));
            break;
        case NominatimClient.GeocoderName:
            // The public Nominatim policy asks for an identifying User-Agent.
            builder.Services.AddHttpClient<NominatimClient>(client =>
            {
                var nominatimUrl = Environment.GetEnvironmentVariable("NOMINATIM_URL") ?? "https://nominatim.openstreetmap.org";
                client.BaseAddress = new Uri(nominatimUrl.TrimEnd('/') + "/");
                client.Timeout = TimeSpan.FromSeconds(20);
                client.DefaultRequestHeaders.UserAgent.ParseAdd("spect-backend-geocoder/1.0");
            });
            geocoderTypes.Add(typeof(NominatimClient));
            break;
        default:
            throw new InvalidOperationException(
                $"Unknown geocoder '{name}' in GEOCODERS. Available: {PhotonClient.GeocoderName}, {NominatimClient.GeocoderName}.");
    }
}

builder.Services.AddTransient<IGeocoder>(services => new ChainedGeocoder(
    geocoderTypes.Select(type => (IGeocoder)services.GetRequiredService(type)).ToList(),
    services.GetRequiredService<ILogger<ChainedGeocoder>>()));

builder.Services.AddSingleton(MediaThumbnailStore.FromEnvironment());

// Producer for start_user_backfill (KAFKA_BOOTSTRAP_SERVERS environment variable).
builder.Services.AddSingleton<IKafkaMessagingService, KafkaMessagingService>();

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
            "The exceptions are start_user_backfill and start_comment_backfill, which start a user data or a comment backfill; call them only when the user explicitly asks for that kind of backfill. " +
            "set_disqus_block and lift_disqus_block block and unblock a user on Disqus; call them only when the user explicitly asks, and call set_disqus_block only when the user said the block type (SMALL = 1 day, MEDIUM = 1 week, LARGE = 1 month, MEGA = indefinite). " +
            "Tools need Disqus user IDs: use search_users to turn a name into an ID, and take comment IDs from the DisqusId of returned comments. " +
            "Thread tools (get_last_threads, search_threads, get_thread_comments, ...) work with thread IDs, which are the ThreadId of returned threads and comments. " +
            "Forum IDs (ForumId of comments and threads) can be resolved to names with get_watched_forums. " +
            "Use get_recent_user_activity for the most recently active users. Use get_user_votes for what a user upvoted or downvoted in a period (statistics and the voted comment IDs). Use get_user_votes_received for how many upvotes or downvotes a user's comments got in a period and from whom, and get_user_vote_balance for the votes a user gave and received in a period side by side. The prompts last_active_users and last_active_threads give ready-made workflows for activity reports. Users are also resources, spect://users/{userId} (completion offers the IDs of users matching a typed name), and the user prompt offers the actions for one user. Forums are resources too, spect://forums/{forumId} (completion offers the IDs of forums matching a typed name), and the forum prompt offers the actions for one forum. " +
            "geocode_place and geocode_places (up to 10 places in one call) turn place names into coordinates; use them when the user asks where a place is, or when analysed comments mention a place, then show the places on a map with show_results (maps). " +
            "Use search_comments to find comments by text and/or author, and search_regorings, get_last_regorings / get_user_regorings for regorings (comments mentioning the regor keywords; search_regorings takes the same query object). A bare \"regor\" in a request is the user called regor, not a regoring. " +
            "To find the ID of an active forum from its name (for example Présház, preshaz-1), use search_forums. To show regorings to the user, use build_regoring_search: like build_comment_search, by default it returns only the query and the client loads the regorings. " +
            "To show comments to the user (a user's or a forum's last comments, or comments that do or do not contain texts), use build_comment_search: by default it returns only the query and the client loads the comments. " +
            "Text conditions are a query object: {\"contains\":\"text\"} (the text appears anywhere in the comment, case-insensitively, also inside a longer word; not an exact match), {\"not\":node}, {\"and\":[nodes]}, {\"or\":[nodes]}, nested freely; a single contains is a complete query. The server validates and normalises it before the database is queried. " +
            "Set its process flag, or read comments with search_comments, get_last_comments or get_user_comments, only when the user explicitly asks you to summarise, analyse, quote or find the context of comments. " +
            "Comments with ImageCount above zero have pictures; get_comment_images returns their thumbnails only. " +
            "get_forum_threads returns the newest threads of one forum. get_forum_comments returns the comments of one forum from the last hours (1 hour by default), and get_forum_last_thread_comments the latest comments of a forum's newest thread; use them only when the user asks you to read or analyse the comments. To read or analyse a whole thread (for example \"analyse the latest thread of Présház\"), use get_forum_last_thread_text or get_thread_text: one compact text with a line per comment, the fewest tokens. " +
            "Name a user like this: when CustomName is set, \"CustomName (DisqusName)\"; otherwise, when OtherNames is set, the OtherNames entry that matched the searched name (or the first one) followed by \"(DisqusName)\"; otherwise just DisqusName. DisqusName is the name the user chose on Disqus, not a former name; leave out the brackets when they would repeat the name. Do not mention the user's further names unless asked. In Hungarian: CustomName is \"SPECT-es név\", DisplayName is \"főelnevezés\", OtherNames are \"egyéb ismert nevek\", Label is \"gyűjtőcímke\"; use these terms when answering in Hungarian. search_users also matches CustomName and OtherNames, so a result whose CustomName or OtherNames entry matches the searched name is that user even when its Disqus name differs. " +
            "Time windows are limited to 31 days; pass either lastHours or from/to, not both. Timestamps are ISO 8601; use format_date to show them to the user in the language of the prompt.";
    })
    .WithHttpTransport(options => options.Stateless = true)
    .WithToolsFromAssembly(serializerOptions: toolSerializerOptions)
    .WithPromptsFromAssembly()
    .WithResourcesFromAssembly()
    .WithCompleteHandler(Completions.CompleteAsync);

var app = builder.Build();
app.Logger.LogInformation("Geocoders in order of precedence: {Geocoders}", string.Join(", ", geocoderNames));
WordCloudBuilder.Preload();
app.MapMcp("/mcp");
app.MapGet("/health/ready", () => Results.Ok("ready"));

await app.RunAsync();
