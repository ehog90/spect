using System.ComponentModel;
using System.Text.Json;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class DisqusBlockTools(UserWorkerApiClient userWorker)
{
    private static readonly string[] Types = ["SMALL", "MEDIUM", "LARGE", "MEGA"];

    [McpServerTool(Name = "set_disqus_block", UseStructuredContent = true, Title = "Block a user on Disqus",
         ReadOnly = false, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Block a user on Disqus for a period: SMALL = 1 day, MEDIUM = 1 week, LARGE = 1 month, MEGA = indefinite. " +
                 "Blocking an already blocked user replaces the block and restarts the period. The owner's profile cannot be blocked. " +
                 "Call it only when the user explicitly asks to block that user and says the block type. " +
                 "When the user asks for a block without saying the type, do not call it: call show_results with the disqusBlockChoice field (userId), because the client only shows the type choice from that block.")]
    public async Task<DisqusBlockResult> SetDisqusBlock(
        [Description("Disqus user ID of the user to block.")] string userId,
        [Description("SMALL (1 day), MEDIUM (1 week), LARGE (1 month) or MEGA (indefinite).")] string type,
        CancellationToken cancellationToken = default)
    {
        var id = ValidateUserId(userId);
        var normalizedType = type?.Trim().ToUpperInvariant() ?? string.Empty;
        if (!Types.Contains(normalizedType))
        {
            throw new ArgumentException($"type must be one of {string.Join(", ", Types)}.");
        }

        var user = await userWorker.SetDisqusBlockAsync(id, normalizedType, cancellationToken);
        return ToResult(id, user);
    }

    [McpServerTool(Name = "lift_disqus_block", UseStructuredContent = true, Title = "Lift a Disqus block",
         ReadOnly = false, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Lift the Disqus block of a user. Call it only when the user explicitly asks for it.")]
    public async Task<DisqusBlockResult> LiftDisqusBlock(
        [Description("Disqus user ID of the user to unblock.")] string userId,
        CancellationToken cancellationToken = default)
    {
        var id = ValidateUserId(userId);
        var user = await userWorker.LiftDisqusBlockAsync(id, cancellationToken);
        return ToResult(id, user);
    }

    private static string ValidateUserId(string userId)
    {
        var id = userId?.Trim() ?? string.Empty;
        if (id.Length == 0)
        {
            throw new ArgumentException("userId is required: use the Disqus user ID (search_users finds it from a name).");
        }

        return id;
    }

    private static DisqusBlockResult ToResult(string userId, JsonElement user) =>
        new(userId, user.ValueKind == JsonValueKind.Object && user.TryGetProperty("disqusBlocked", out var block)
            && block.ValueKind != JsonValueKind.Null
            ? block.Clone()
            : null);
}

/// <param name="UserId">The Disqus user ID.</param>
/// <param name="DisqusBlocked">The user's Disqus block after the call (type and period); <c>null</c> when the user is not blocked.</param>
public sealed record DisqusBlockResult(string UserId, JsonElement? DisqusBlocked);
