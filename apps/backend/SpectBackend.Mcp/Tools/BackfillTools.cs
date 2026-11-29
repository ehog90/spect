using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class BackfillTools(IKafkaMessagingService kafka)
{
    // Consumed by spect-user-worker (OutdatedUsersConsumerService), which starts the backfill run.
    private const string CheckOutdatedUsersTopic = "check_outdated_users";

    private const int MaxHours = 8760;

    [McpServerTool(Name = "start_user_backfill", UseStructuredContent = true, Title = "Start a user backfill",
         ReadOnly = false, Idempotent = false, Destructive = false, OpenWorld = false),
     Description("Start a user data backfill: the user worker refreshes the users whose data was not updated in the last N hours. " +
                 "Only starts the run and returns at once; it does not wait for it or report its progress. " +
                 "Starting a new backfill cancels the one already running. " +
                 "Call it only when the user explicitly asks for a backfill, and ask for the number of hours if it was not given.")]
    public async Task<BackfillStarted> StartUserBackfill(
        [Description("Refresh the users not updated in the last this many hours (1-8760).")] int hours)
    {
        if (hours is < 1 or > MaxHours)
        {
            throw new ArgumentException($"hours must be between 1 and {MaxHours}.");
        }

        var requestedAt = DateTime.UtcNow;
        var published = await kafka.PublishAsync(CheckOutdatedUsersTopic,
            new CheckOutdatedUsersMessage(hours, requestedAt));
        if (!published)
        {
            throw new InvalidOperationException("The backfill could not be started: the request was not delivered to Kafka.");
        }

        return new BackfillStarted(hours, requestedAt);
    }

    private sealed record CheckOutdatedUsersMessage(int Hours, DateTime RequestedAt);
}

/// <param name="Hours">The look-back window the backfill was started with.</param>
/// <param name="RequestedAt">When the start request was sent (UTC).</param>
public sealed record BackfillStarted(int Hours, DateTime RequestedAt);
