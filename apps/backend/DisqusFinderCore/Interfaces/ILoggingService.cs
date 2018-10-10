using System;
using System.Net;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface ILoggingService
    {
        void LogDisqusApiError(HttpStatusCode errorCode, WatchedForum watchedForum, Exception exception = null);
    }
}