using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IDisqusClient
    {
        Task<DisqusThread> GetThreadInfoFromDisqus(string threadId);

        Task<WatchedEntityCommentsResult> GetLastCommentsForWatchedForum(TimeSpan timeSpan,
            WatchedForum watchedForum);

        Task<List<DisqusThread>> GetLastThreadsForWatchedForum(TimeSpan timeSpan,
            WatchedForum watchedForum);

        Task<List<DisqusUser>> GetAllUsersFromForum(string forumId);
        
        Task BanFromEszhaz(DisqusUserWithPercentile disqusUser, string forumId);

        Task VoteComment(Comment comment, bool isDownVote = false);

        Task BlockUser(string userId);

        Task ReplyToComment(string parentId, string threadId, string message);
    }
}