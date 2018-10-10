using System;
using System.IO;
using System.Net;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class LoggingService: ILoggingService
    {
        private static readonly string LOG_DIR = "./logs";
        private static readonly string DISQUS_COMMENT_LOG_FILE = $"{LOG_DIR}/disqus_comment_api_errors.log";

        public LoggingService()
        {
            if (!Directory.Exists(LOG_DIR))
            {
                Directory.CreateDirectory(LOG_DIR);
            }
        }

        public void LogDisqusApiError(HttpStatusCode errorCode, WatchedForum watchedForum, Exception exception = null)
        {
            using (StreamWriter streamWriter = File.AppendText(DISQUS_COMMENT_LOG_FILE))
            {
                streamWriter.WriteLine($"[{DateTime.Now} Error getting comments from {watchedForum.Name}: Code {errorCode}, Exception: {exception}");
            }
        }
        
        
    }
}