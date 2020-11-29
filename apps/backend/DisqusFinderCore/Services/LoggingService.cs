using System;
using System.IO;
using System.Net;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.Extensions.Logging;

namespace DisqusFinderCore.Services
{
    public class LoggingService : ILoggingService
    {
        private readonly ILogger<LoggingService> _logger;
        private static readonly string LOG_DIR = "./logs";
        private static readonly string DISQUS_COMMENT_LOG_FILE = $"{LOG_DIR}/disqus_comment_api_errors.log";

        public LoggingService(ILogger<LoggingService> logger)
        {
            _logger = logger;
            if (!Directory.Exists(LOG_DIR)) Directory.CreateDirectory(LOG_DIR);
        }

        public void LogDisqusApiError(HttpStatusCode errorCode, WatchedForum watchedForum, Exception exception = null)
        {
            using (var streamWriter = File.AppendText(DISQUS_COMMENT_LOG_FILE))
            {
                var error =
                    $"[{DateTime.Now} Error getting comments from {watchedForum.Name}: Code {errorCode}, Exception: {exception}";
                _logger.LogError(error);
                streamWriter.WriteLine(error);
            }
        }
    }
}