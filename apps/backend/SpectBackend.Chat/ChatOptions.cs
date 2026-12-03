namespace SpectBackend.Chat;

/// <summary>
/// Chat settings, read from environment variables (or appsettings). The Anthropic connection itself is configured
/// by the SDK's own variables: <c>ANTHROPIC_BASE_URL</c> (for example a Bifrost gateway) and
/// <c>ANTHROPIC_API_KEY</c> or <c>ANTHROPIC_AUTH_TOKEN</c>.
/// </summary>
public sealed class ChatOptions(IConfiguration configuration)
{
    /// <summary>
    /// Model ID, from <c>CHAT_MODEL</c>. Defaults to <c>claude-haiku-5-5</c> (Claude API); behind a Bedrock-backed
    /// gateway such as Bifrost use the Bedrock ID, for example <c>us.anthropic.claude-haiku-5-5</c>.
    /// </summary>
    public string Model { get; } = configuration["CHAT_MODEL"] is { Length: > 0 } model ? model : "claude-haiku-5-5";

    /// <summary>
    /// Model that extracts the places from comments for <c>locate_places</c>, from <c>CHAT_PLACE_MODEL</c>. Defaults to
    /// <see cref="Model"/>.
    /// </summary>
    public string PlaceModel { get; } = configuration["CHAT_PLACE_MODEL"] is { Length: > 0 } placeModel
        ? placeModel
        : configuration["CHAT_MODEL"] is { Length: > 0 } model ? model : "claude-haiku-5-5";

    /// <summary>Output token limit of one model call (thinking included), from <c>CHAT_MAX_TOKENS</c>. Default 64000.</summary>
    public int MaxTokens { get; } = int.TryParse(configuration["CHAT_MAX_TOKENS"], out var maxTokens) && maxTokens > 0
        ? maxTokens
        : 64000;

    /// <summary>Effort (<c>low</c>, <c>medium</c>, <c>high</c>, <c>xhigh</c>, <c>max</c>), from <c>CHAT_EFFORT</c>. Default <c>medium</c>.</summary>
    public string Effort { get; } = configuration["CHAT_EFFORT"] is { Length: > 0 } effort ? effort : "medium";

    /// <summary>
    /// Chat instructions, from <c>CHAT_SYSTEM_PROMPT</c> (text) or else the file at <c>CHAT_SYSTEM_PROMPT_FILE</c>
    /// (default: <c>system-prompt.md</c> next to the app). The MCP server's tool instructions are always appended.
    /// </summary>
    public string SystemPrompt { get; } = ReadSystemPrompt(configuration);

    /// <summary>
    /// Use the API's server-side refusal fallback, from <c>CHAT_SERVER_FALLBACK</c> (default <c>true</c>). Always off
    /// for Claude Haiku models: they have no server-side fallback (a fallback model list is rejected with a 400).
    /// </summary>
    public bool ServerFallback => _serverFallback && !Model.Contains("haiku", StringComparison.OrdinalIgnoreCase);

    private readonly bool _serverFallback =
        !bool.TryParse(configuration["CHAT_SERVER_FALLBACK"], out var fallback) || fallback;

    private static string ReadSystemPrompt(IConfiguration configuration)
    {
        if (configuration["CHAT_SYSTEM_PROMPT"] is { Length: > 0 } prompt)
        {
            return prompt;
        }

        var path = configuration["CHAT_SYSTEM_PROMPT_FILE"] is { Length: > 0 } file
            ? file
            : Path.Combine(AppContext.BaseDirectory, "system-prompt.md");
        return File.ReadAllText(path);
    }
}
