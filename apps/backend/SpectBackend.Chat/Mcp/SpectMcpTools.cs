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
