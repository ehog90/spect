using SpectBackend.Constants;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Reactor;

/// <summary>
/// Side effects triggered by a processed comment: reporting flagbotted users' comments, upvoting, and
/// push-notifying about regorings. Each reaction is independent, so one failing never blocks the others.
/// </summary>
public sealed class CommentReactor(
    IDisqusClient disqusClient,
    IFirebaseService firebaseService,
    ReferenceDataCache referenceData,
    ILogger<CommentReactor> logger)
{
    public async Task ReactAsync(Comment comment)
    {
        await ReportFlagbottedAsync(comment);
        await UpvoteAsync(comment);
        await NotifyRegoringAsync(comment);
    }

    private async Task ReportFlagbottedAsync(Comment comment)
    {
        var author = comment.CommentBody.Author;
        if (!referenceData.IsFlagbotted(author?.UserId))
        {
            return;
        }

        var robots = referenceData.Robots;
        logger.LogInformation("🚩 Flagbotted user {UserId} ({DisplayName}) commented; reporting with {RobotCount} robots",
            author!.UserId, author.DisplayName, robots.Count);

        var failed = 0;
        foreach (var robot in robots)
        {
            try
            {
                await disqusClient.ReportComment(comment, robot);
            }
            catch (Exception exception)
            {
                failed++;
                logger.LogError(exception, "❌ Reporting comment {DisqusId} failed for a robot",
                    comment.CommentBody.DisqusId);
            }
        }

        logger.LogInformation("🚩 Reported comment {DisqusId}: {Succeeded}/{Total} robots succeeded",
            comment.CommentBody.DisqusId, robots.Count - failed, robots.Count);
    }

    private async Task UpvoteAsync(Comment comment)
    {
        if (!comment.ContainsVerticallyAndUpperCase("ész"))
        {
            return;
        }

        try
        {
            await disqusClient.VoteComment(comment, VoteDirection.UP, BuiltInUsers.REGOR);
            logger.LogInformation("👍 Upvoted comment {DisqusId} by {UserId}", comment.CommentBody.DisqusId,
                comment.CommentBody.Author?.UserId);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "❌ Upvoting comment {DisqusId} failed", comment.CommentBody.DisqusId);
        }
    }

    private async Task NotifyRegoringAsync(Comment comment)
    {
        if (!comment.IsRegorable())
        {
            return;
        }

        try
        {
            await firebaseService.NotifyAsync(comment, "r");
            logger.LogInformation("🔔 Regoring notification sent for comment {DisqusId}", comment.CommentBody.DisqusId);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "❌ Regoring notification for comment {DisqusId} failed",
                comment.CommentBody.DisqusId);
        }
    }
}
