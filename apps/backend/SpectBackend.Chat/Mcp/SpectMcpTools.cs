using System.Text.Json;
using Anthropic.Models.Beta.Messages;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;

namespace SpectBackend.Chat.Mcp;

/// <summary>
/// Connection to the SpectBackend.Mcp server. Claude cannot reach that server itself (it runs on the internal
/// network), so this service lists its tools as Claude client tools and runs Claude's tool calls against it.
/// </summary>
public sealed class SpectMcpTools(IConfiguration configuration, ILoggerFactory loggerFactory) : IAsyncDisposable
{
    private readonly SemaphoreSlim _connectLock = new(1, 1);
    private readonly ILogger _logger = loggerFactory.CreateLogger<SpectMcpTools>();
    private McpClient? _client;
    private IReadOnlyList<(string Name, BetaToolUnion Definition)> _definitions = [];
    private string? _instructions;

    /// <summary>MCP server endpoint, from <c>MCP_URL</c> (default <c>http://localhost:5030/mcp</c>).</summary>
    private Uri Endpoint => new(configuration["MCP_URL"] ?? "http://localhost:5030/mcp");

    /// <summary>Connects on first use and returns the tool definitions and the server's instructions.</summary>
    /// <param name="exclude">Names of MCP tools Claude must not get, because the client does that work itself.</param>
    public async Task<(IReadOnlyList<BetaToolUnion> Tools, string? Instructions)> GetToolsAsync(
        IReadOnlySet<string> exclude, CancellationToken cancellationToken)
    {
        var client = await EnsureConnectedAsync(cancellationToken);
        if (DateTime.UtcNow - _listedAt > ToolListMaxAge)
        {
            // The MCP server can be redeployed with new tools while this connection lives on (the transport is
            // stateless), so the list is refreshed instead of kept from the first connection.
            try
            {
                await ListToolsAsync(client, cancellationToken);
            }
            catch (Exception exception) when (exception is HttpRequestException or IOException
                                                  or ModelContextProtocol.McpException)
            {
                _logger.LogWarning(exception, "Could not refresh the MCP tool list, using the previous one");
            }
        }

        var tools = _definitions
            .Where(tool => !exclude.Contains(tool.Name))
            .Select(tool => tool.Definition)
            .ToList();
        return (tools, _instructions);
    }

    private static readonly TimeSpan ToolListMaxAge = TimeSpan.FromMinutes(1);
    private DateTime _listedAt = DateTime.MinValue;

    private async Task ListToolsAsync(McpClient client, CancellationToken cancellationToken)
    {
        var tools = await client.ListToolsAsync(cancellationToken: cancellationToken);
        _definitions = tools
            .Select(tool => (tool.ProtocolTool.Name, (BetaToolUnion)ToDefinition(tool.ProtocolTool)))
            .ToList();
        _listedAt = DateTime.UtcNow;
    }

    /// <summary>Runs a tool on the MCP server. A failed call is returned as a result with <c>IsError</c> set.</summary>
    public async Task<CallToolResult> CallAsync(string name, IReadOnlyDictionary<string, JsonElement> input,
        CancellationToken cancellationToken)
    {
        var client = await EnsureConnectedAsync(cancellationToken);
        var arguments = input.ToDictionary(pair => pair.Key, object? (pair) => pair.Value);
        try
        {
            return await client.CallToolAsync(name, arguments, cancellationToken: cancellationToken);
        }
        catch (ModelContextProtocol.McpException exception)
        {
            return new CallToolResult
            {
                IsError = true,
                Content = [new TextContentBlock { Text = exception.Message }]
            };
        }
        catch (Exception exception) when (exception is HttpRequestException or IOException)
        {
            // The server may have restarted; reconnect on the next call.
            _logger.LogWarning(exception, "MCP call {Tool} failed, reconnecting on next use", name);
            await ResetAsync();
            throw;
        }
    }

    /// <summary>The prompts of the MCP server (name, title, description, arguments), for the chat's slash commands.</summary>
    public async Task<IReadOnlyList<Prompt>> ListPromptsAsync(CancellationToken cancellationToken)
    {
        var client = await EnsureConnectedAsync(cancellationToken);
        var prompts = await RunAsync(() => client.ListPromptsAsync(cancellationToken: cancellationToken).AsTask(),
            "prompts/list");
        return prompts.Select(prompt => prompt.ProtocolPrompt).ToList();
    }

    /// <summary>Gets a prompt of the MCP server with its arguments. An unknown prompt or bad argument throws <see cref="ModelContextProtocol.McpException"/>.</summary>
    public async Task<GetPromptResult> GetPromptAsync(string name, IReadOnlyDictionary<string, string> arguments,
        CancellationToken cancellationToken)
    {
        var client = await EnsureConnectedAsync(cancellationToken);
        var values = arguments.ToDictionary(pair => pair.Key, object? (pair) => pair.Value);
        return await RunAsync(
            () => client.GetPromptAsync(name, values, cancellationToken: cancellationToken).AsTask(),
            "prompts/get " + name);
    }

    /// <summary>
    /// Users matching a typed name, as <c>spect://users/{userId}</c> resources, for the <c>@</c> mention of the
    /// <c>/user</c> command. Runs the MCP tool <c>search_users</c>, which also matches custom and other names.
    /// </summary>
    public async Task<IReadOnlyList<UserMention>> SearchUserMentionsAsync(string query, int limit,
        CancellationToken cancellationToken)
    {
        var result = await CallAsync("search_users", new Dictionary<string, JsonElement>
        {
            ["keyword"] = JsonSerializer.SerializeToElement(query),
            ["limit"] = JsonSerializer.SerializeToElement(limit)
        }, cancellationToken);
        return ListResult(result, "search_users").EnumerateArray().Select(UserMention.Read).OfType<UserMention>()
            .ToList();
    }

    /// <summary>
    /// Active forums whose name or ID contains the typed text (all active forums for an empty text), as
    /// <c>spect://forums/{forumId}</c> resources, for the <c>@</c> mention of the <c>/forum</c> command. Runs the MCP
    /// tool <c>search_forums</c>, which ignores case and accents.
    /// </summary>
    public async Task<IReadOnlyList<ForumMention>> SearchForumMentionsAsync(string? query, int limit,
        CancellationToken cancellationToken)
    {
        var arguments = new Dictionary<string, JsonElement>();
        if (!string.IsNullOrWhiteSpace(query))
        {
            arguments["name"] = JsonSerializer.SerializeToElement(query.Trim());
        }

        var json = ListResult(await CallAsync("search_forums", arguments, cancellationToken), "search_forums");
        return json.EnumerateArray().Select(ForumMention.Read).OfType<ForumMention>().Take(limit).ToList();
    }

    /// <summary>The array of a tool result that returns a list; throws when the tool failed.</summary>
    private static JsonElement ListResult(CallToolResult result, string tool)
    {
        if (result.IsError == true)
        {
            throw new ModelContextProtocol.McpException(
                result.Content.OfType<TextContentBlock>().FirstOrDefault()?.Text ?? tool + " failed.");
        }

        // A list result is wrapped as { "result": [...] } in the structured content; the text holds the plain array.
        var json = result.StructuredContent is { } structured
            ? structured
            : JsonSerializer.Deserialize<JsonElement>(
                result.Content.OfType<TextContentBlock>().FirstOrDefault()?.Text ?? "[]");
        if (json.ValueKind == JsonValueKind.Object && json.TryGetProperty("result", out var wrapped))
        {
            json = wrapped;
        }

        return json.ValueKind == JsonValueKind.Array ? json : JsonSerializer.SerializeToElement(Array.Empty<object>());
    }

    // Like CallAsync: a dropped connection is reset so the next use reconnects.
    private async Task<T> RunAsync<T>(Func<Task<T>> request, string what)
    {
        try
        {
            return await request();
        }
        catch (Exception exception) when (exception is HttpRequestException or IOException)
        {
            _logger.LogWarning(exception, "MCP {Request} failed, reconnecting on next use", what);
            await ResetAsync();
            throw;
        }
    }

    private async Task<McpClient> EnsureConnectedAsync(CancellationToken cancellationToken)
    {
        if (_client is { } connected)
        {
            return connected;
        }

        await _connectLock.WaitAsync(cancellationToken);
        try
        {
            if (_client is not null)
            {
                return _client;
            }

            var transport = new HttpClientTransport(new HttpClientTransportOptions
            {
                Endpoint = Endpoint,
                Name = "spect-mcp"
            }, loggerFactory);
            var client = await McpClient.CreateAsync(transport, new McpClientOptions
            {
                ClientInfo = new Implementation { Name = "spect-chat", Version = "1.0.0" }
            }, loggerFactory, cancellationToken);

            await ListToolsAsync(client, cancellationToken);
            _instructions = client.ServerInstructions;
            _client = client;
            _logger.LogInformation("Connected to MCP server {Endpoint} with {Count} tools", Endpoint, _definitions.Count);
            return client;
        }
        finally
        {
            _connectLock.Release();
        }
    }

    private static BetaTool ToDefinition(ModelContextProtocol.Protocol.Tool tool)
    {
        // Pass the server's JSON schema through unchanged.
        var schema = tool.InputSchema.EnumerateObject()
            .ToDictionary(property => property.Name, property => property.Value.Clone());
        return new BetaTool
        {
            Name = tool.Name,
            Description = tool.Description ?? tool.Title ?? tool.Name,
            InputSchema = InputSchema.FromRawUnchecked(schema)
        };
    }

    private async Task ResetAsync()
    {
        var client = Interlocked.Exchange(ref _client, null);
        if (client is not null)
        {
            await client.DisposeAsync();
        }
    }

    public async ValueTask DisposeAsync() => await ResetAsync();
}

/// <summary>A user offered for an <c>@</c> mention: the MCP resource URI and what the menu shows.</summary>
/// <param name="Uri"><c>spect://users/{userId}</c>.</param>
/// <param name="UserId">Disqus user ID, the <c>userId</c> argument of the <c>user</c> prompt.</param>
/// <param name="Name">Main name: the custom name, else the first other name, else the Disqus name.</param>
/// <param name="DisqusName">The name the user chose on Disqus; null when unknown.</param>
/// <param name="Username">The Disqus username; null when unknown.</param>
/// <param name="Label">The user's label; null when none.</param>
public sealed record UserMention(string Uri, string UserId, string Name, string? DisqusName, string? Username,
    string? Label)
{
    public const string UriPrefix = "spect://users/";

    public static UserMention? Read(JsonElement user)
    {
        string? Get(JsonElement element, string name) =>
            element.ValueKind == JsonValueKind.Object &&
            element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                ? value.GetString()
                : null;

        var userId = Get(user, "userId");
        if (string.IsNullOrEmpty(userId))
        {
            return null;
        }

        var username = user.TryGetProperty("lastKnownNames", out var names) && names.ValueKind == JsonValueKind.Array
            ? names.EnumerateArray().Select(n => Get(n, "userName")).FirstOrDefault(n => !string.IsNullOrWhiteSpace(n))
            : null;
        var disqusName = Get(user, "disqusName");
        return new UserMention(UriPrefix + System.Uri.EscapeDataString(userId), userId,
            Get(user, "displayName") ?? disqusName ?? username ?? userId, disqusName, username, Get(user, "label"));
    }
}

/// <summary>A forum offered for an <c>@</c> mention of the <c>/forum</c> command.</summary>
/// <param name="Uri"><c>spect://forums/{forumId}</c>.</param>
/// <param name="ForumId">Disqus forum ID (short name), the <c>forumId</c> argument of the <c>forum</c> prompt.</param>
/// <param name="Name">The forum's display name; the ID when it has none.</param>
public sealed record ForumMention(string Uri, string ForumId, string Name)
{
    public const string UriPrefix = "spect://forums/";

    public static ForumMention? Read(JsonElement forum)
    {
        string? Get(string name) =>
            forum.ValueKind == JsonValueKind.Object &&
            forum.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String &&
            !string.IsNullOrWhiteSpace(value.GetString())
                ? value.GetString()!.Trim()
                : null;

        var forumId = Get("disqusId");
        return forumId is null
            ? null
            : new ForumMention(UriPrefix + System.Uri.EscapeDataString(forumId), forumId, Get("name") ?? forumId);
    }
}
