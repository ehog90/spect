using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Services;

namespace DisqusFinderCore.Interfaces
{
    public enum VoteDirection
    {
        UP,
        DOWN,
        REMOVE
    }

    public enum ReportReason
    {
        HARASSMENT,
        SPAM,
        INAPPROPRIATE_CONTENT,
        THREAT,
        IMPERSONATION,
        PRIVATE_INFORMATION,
        DISAGREE,
    }

    public interface IDisqusClient
    {
        Task<DisqusThread> GetThreadInfoFromDisqus(string threadId);

        Task<WatchedEntityCommentsResult> GetLastCommentsForWatchedForum(TimeSpan timeSpan,
            WatchedForum watchedForum);

        Task<List<DisqusThread>> GetLastThreadsForWatchedForum(TimeSpan timeSpan,
            WatchedForum watchedForum);

        Task<List<DisqusUser>> GetAllUsersFromForum(string forumId);

        Task BanFromEszhaz(DisqusUserWithPercentile disqusUser, string forumId);

        Task UnBanFromEszhaz(DisqusUserWithPercentile disqusUser, string forumId);

        Task VoteComment(Comment comment, VoteDirection voteDirection, DisqusCredential disqusCredential);

        Task BlockUser(string userId, DisqusCredential disqusCredential);
        
        Task UnBlockUser(string userId, DisqusCredential disqusCredential);

        Task ReportComment(Comment comment, DisqusCredential disqusCredential, ReportReason reportReason = ReportReason.SPAM);

        Task ReplyToComment(string parentId, string threadId, string message, DisqusCredential disqusCredential);
    }
}