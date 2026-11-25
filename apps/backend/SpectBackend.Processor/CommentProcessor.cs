using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;
using MongoDB.Bson;

namespace SpectBackend.Processor;

/// <summary>
/// Persists a comment and its statistics. Reactions to it (flagbot reports, upvotes, push notifications)
/// live in SpectBackend.Reactor, which consumes the "comments" topic published after this runs.
/// </summary>
public sealed class CommentProcessor(
    IMongoDao mongoDao,
    IMediaHandlerService mediaHandlerService,
    IKafkaMessagingService kafka,
    ILogger<CommentProcessor> logger)
{
    public async Task PushNewCommentAsync(Comment comment)
    {
        var commentText = comment.CommentBody.Message.Raw?.Replace("\r", " ").Replace("\n", " ") ?? string.Empty;
        logger.LogInformation("💬 [{ForumId}] New comment received by {DisplayName}: {CommentText}",
            comment.ForumId, comment.CommentBody.Author.DisplayName, commentText);

        await mediaHandlerService.RequestConversionAsync(comment);
        await mongoDao.SaveCommentAsync(comment);
        await mongoDao.UpdateThreadLastPushAsync(comment.ThreadBody.ThreadId, comment.CommentBody.Time);
        await mongoDao.IncrementThreadStatsAsync(comment.ThreadBody.ThreadId, comment.CommentBody.Time,
            comments: 1, votes: 0);

        await mongoDao.PushForumStatAsync(new StatisticsEntry(StatisticsType.OVERALL, ObjectId.Empty, comment));

        if (comment.IsRegorable())
        {
            await mongoDao.SaveCommentToRegoringsAsync(comment);
            await kafka.PublishAsync("regorings", comment);
        }
    }
}

