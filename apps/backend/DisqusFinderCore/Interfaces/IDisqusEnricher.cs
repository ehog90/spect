using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IDisqusEnricher
    {
        Task<Comment> GetCommentForSave(DisqusComment disqusComment);

        Task<WatchedEntityCommentsResult> GetLastCommentsForWatchedForum(TimeSpan timeSpan, WatchedForum watchedForum);

        Task<Tuple<EntityStatus, DisqusUser>> GetStatusForUser(string userId);
    }
}