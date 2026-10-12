using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using Newtonsoft.Json;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Microservice;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class MediaHandlerService : IMediaHandlerService
    {
        private static readonly string MediaBaseDir = Environment.GetEnvironmentVariable("MEDIA_BASE_DIR") ?? "/dm";
        private static readonly string FullImagesDir = Path.Combine(MediaBaseDir, "full-images");
        private static readonly string ThumbnailsDir = Path.Combine(MediaBaseDir, "thumbnails");
        private const string ConvertRequestTopic = "media_convert_requests";
        private const string SavedMediaTopic = "saved_media";
        private const int MediaVersion = 2;

        private static readonly JsonSerializerSettings SerializerSettings = new()
        {
            DateTimeZoneHandling = DateTimeZoneHandling.Utc
        };

        private readonly IMongoDao _mongoDao;
        private readonly IKafkaMessagingService _kafkaMessagingService;
        private readonly IMediaCache _mediaCache;
        private readonly ILogger<MediaHandlerService> _logger;

        public MediaHandlerService(IMongoDao mongoDao, IKafkaMessagingService kafkaMessagingService,
            IMediaCache mediaCache, ILogger<MediaHandlerService> logger)
        {
            _mongoDao = mongoDao;
            _kafkaMessagingService = kafkaMessagingService;
            _mediaCache = mediaCache;
            _logger = logger;
        }

        public async Task RequestConversionAsync(Comment comment)
        {
            var allMedia = comment.UnsavedMedia?.ToArray() ?? Array.Empty<LegacyMedia>();
            var images = allMedia.Where(x => x.DisqusMediaType == "1" || x.DisqusMediaType == "2").ToArray();
            comment.UnsavedMedia = allMedia.Where(x => x.DisqusMediaType == "3");
            comment.Images = Array.Empty<MediaWithComments>();
            if (images.Length == 0)
            {
                return;
            }

            var forConversion = comment.Clone();
            forConversion.UnsavedMedia = images;
            using var json = JsonDocument.Parse(JsonConvert.SerializeObject(forConversion, SerializerSettings));
            await _kafkaMessagingService.PublishAsync(ConvertRequestTopic,
                new MediaConversionRequest(json.RootElement.Clone(), images.Select(x => x.ResolvedUrl).ToList()));
        }

        public async Task SaveConvertedMediaAsync(MediaConversionResult result)
        {
            var comment = JsonConvert.DeserializeObject<Comment>(result.Comment.GetRawText(), SerializerSettings);
            foreach (var converted in result.Media)
            {
                try
                {
                    var legacy = await _mongoDao.GetSavedMediaByIdAsync(converted.LegacyName);
                    if (legacy is { Version: null })
                    {
                        RemoveLegacyFiles(legacy.Name);
                        await _mongoDao.RemoveSavedMediaAsync(converted.LegacyName, CancellationToken.None);
                        await _mediaCache.RemoveFromLatestAsync(converted.LegacyName);
                    }

                    var mediaWithComments = new MediaWithComments
                    {
                        Author = comment.CommentBody.Author,
                        Checksum = converted.Checksum,
                        Version = MediaVersion,
                        MediaInfo = comment.UnsavedMedia?.FirstOrDefault(x => x.ResolvedUrl == converted.SourceUrl),
                        Name = converted.Name,
                        Path = converted.Path,
                        LastTime = comment.CommentBody.Time,
                        LastForum = comment.ForumId,
                        IsAnimated = converted.IsAnimated,
                        Extension = converted.Extension,
                        Size = converted.Size,
                        Comments = legacy?.Comments ?? Array.Empty<Comment>()
                    };
                    var savedMedia =
                        await _mongoDao.AddSavedMediaAsync(CancellationToken.None, mediaWithComments, comment);
                    await _mediaCache.AddToLatestAsync(savedMedia);
                    await _kafkaMessagingService.PublishAsync(SavedMediaTopic,
                        BasicMediaInfo.FromMediaObject(savedMedia));
                }
                catch (Exception exception)
                {
                    if (exception.Message.Contains("duplicate key error index"))
                    {
                        _logger.LogWarning("🔁 {Name}: Media is already saved to the database", converted.Name);
                    }
                    else
                    {
                        _logger.LogError(exception, "🚫 {Name}: Failed to persist media", converted.Name);
                    }
                }
            }
        }

        private void RemoveLegacyFiles(string name)
        {
            _logger.LogWarning("♻️ {Name}: Media is already saved in old format, removing...", name);
            try
            {
                File.Delete(Path.Join(FullImagesDir, name));
                File.Delete(Path.Join(ThumbnailsDir, $"{name}.jpg"));
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "🗑️ {Name}: Unable to delete legacy media", name);
            }
        }

        public void UnlinkMedia(string name)
        {
            try
            {
                File.Delete(Path.Combine(ThumbnailsDir, $"{name}.jpg"));
                File.Delete(Path.Combine(FullImagesDir, name));
            }
            catch (Exception e)
            {
                _logger.LogError("🔗 Media unlink error: {E}", e);
            }
        }
    }
}
