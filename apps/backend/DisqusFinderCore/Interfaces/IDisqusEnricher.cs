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
        Task<Comment> EnrichWithThread(DisqusComment disqusComment);

        Task<Comment> EnrichWithThread(Comment comment, string threadId);
    }
}