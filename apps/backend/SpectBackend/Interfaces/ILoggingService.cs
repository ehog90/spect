using System;
using System.Net;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface ILoggingService
    {
        void LogDisqusApiError(HttpStatusCode errorCode, WatchedForum watchedForum, Exception exception = null);
    }
}