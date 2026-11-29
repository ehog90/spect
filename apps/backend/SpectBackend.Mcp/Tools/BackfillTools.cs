using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Interfaces;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class BackfillTools(IKafkaMessagingService kafka, CommentBrokerApiClient commentBroker)
{
    // Consumed by spect-user-worker (OutdatedUsersConsumerService), which starts the backfill run.
    private const string CheckOutdatedUsersTopic = "check_outdated_users";

    private const int MaxHours = 8760;

    [McpServerTool(Name = "start_user_backfill", UseStructuredContent = true, Title = "Start a user backfill",
         ReadOnly = false, Idempotent = false, Destructive = false, OpenWorld = false),
     Description("Start a user data backfill: the user worker refreshes the users whose data was not updated in the last N hours. " +
                 "Only starts the run and returns at once; it does not wait for it or report its progress. " +
                 "Starting a new user backfill cancels the one already running. " +
                 "Call it only when the user explicitly asks for a user backfill. When the user asks for a backfill without saying whether users or comments, do not call it: ask with the backfill choice block.")]
    public async Task<BackfillStarted> StartUserBackfill(
        [Description("Refresh the users not updated in the last this many hours (1-8760).")] int hours)
    {
        ValidateHours(hours);
        var requestedAt = DateTime.UtcNow;
        var published = await kafka.PublishAsync(CheckOutdatedUsersTopic,
            new CheckOutdatedUsersMessage(hours, requestedAt));
        if (!published)
        {
            throw new InvalidOperationException("The backfill could not be started: the request was not delivered to Kafka.");
        }

        return new BackfillStarted(hours, requestedAt);
    }

    [McpServerTool(Name = "start_comment_backfill", UseStructuredContent = true, Title = "Start a comment backfill",
         ReadOnly = false, Idempotent = false, Destructive = false, OpenWorld = false),
     Description("Start a comment backfill: the comment broker fetches the comments of the watched forums from the last N hours again. " +
                 "Only starts the run and returns at once; it does not wait for it or report its progress. " +
                 "Fails when a comment backfill is already running. The broker caps the look-back at its comment cache window; EarliestTime is the oldest time actually covered. " +
                 "Call it only when the user explicitly asks for a comment backfill. When the user asks for a backfill without saying whether users or comments, do not call it: ask with the backfill choice block.")]
    public async Task<CommentBackfillResult> StartCommentBackfill(
        [Description("Backfill the comments of the last this many hours (1-8760).")] int hours,
        CancellationToken cancellationToken = default)
    {
        ValidateHours(hours);
        var started = await commentBroker.StartBackfillAsync(hours, cancellationToken);
        return new CommentBackfillResult(started.BackfillId, hours, started.StartTime, started.EarliestTime);
    }

    private static void ValidateHours(int hours)
    {
        if (hours is < 1 or > MaxHours)
        {
            throw new ArgumentException($"hours must be between 1 and {MaxHours}.");
        }
    }

    private sealed record CheckOutdatedUsersMessage(int Hours, DateTime RequestedAt);
}

/// <param name="Hours">The look-back window the backfill was started with.</param>
/// <param name="RequestedAt">When the start request was sent (UTC).</param>
public sealed record BackfillStarted(int Hours, DateTime RequestedAt);

/// <param name="BackfillId">ID of the run, as in the broker's <c>backfill_progress</c> messages.</param>
/// <param name="RequestedHours">The hours asked for.</param>
/// <param name="StartTime">When the run started (UTC).</param>
/// <param name="EarliestTime">Oldest comment time covered; later than requested when the broker capped the window.</param>
public sealed record CommentBackfillResult(string BackfillId, int RequestedHours, DateTime StartTime, DateTime EarliestTime);
