using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IDisqusEnricher
    {
        Task<WatchedEntityCommentsResult> GetLastCommentsForWatchedEntity(TimeSpan timeSpan, WatchedForum watchedForum);

        Task<Comment> GetCommentForSave(DisqusComment disqusComment);

        Task<IEnumerable<WatchedEntityCommentsResult>> GetLastCommentsForWatchedEntities(TimeSpan timeSpan, IEnumerable<WatchedForum> watchedForums);

        Task<EntityStatus> GetStatusForUser(string userId);
    }
}