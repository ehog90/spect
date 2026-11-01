using SpectBackend.Constants;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;
using MongoDB.Bson;

namespace SpectBackend.Processor;

public sealed class CommentProcessor(
    IMongoDao mongoDao,
    IMediaHandlerService mediaHandlerService,
    IFirebaseService firebaseService,
    IDisqusClient disqusClient,
    IKafkaMessagingService kafka,
    ReferenceDataCache referenceData,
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

        if (comment.IsAuthorOf(referenceData.FlagbottedUsers))
        {
            foreach (var robot in referenceData.Robots)
            {
                await disqusClient.ReportComment(comment, robot);
            }
        }

        if (comment.ContainsVerticallyAndUpperCase("ész"))
        {
            await disqusClient.VoteComment(comment, VoteDirection.UP, BuiltInUsers.REGOR);
        }

        await mongoDao.PushForumStatAsync(new StatisticsEntry(StatisticsType.OVERALL, ObjectId.Empty, comment));

        if (comment.IsRegorable())
        {
            await mongoDao.SaveCommentToRegoringsAsync(comment);
            await kafka.PublishAsync("regorings", comment);
            await firebaseService.NotifyAsync(comment, "r");
        }
    }
}

