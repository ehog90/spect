using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;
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

        // Disqus media type codes ("dMt"): "1" and "2" are converted and saved, "3" is kept as unsaved media.
        private const string ImageMediaType = "1";
        private const string UnsavedMediaType = "3";
        private static readonly HashSet<string> ConvertibleMediaTypes = new() { ImageMediaType, "2" };
        private const string InlineMediaProvider = "inline";

        // Matches image URLs embedded directly in the comment body (plain text or <a>/<img> markup),
        // optionally followed by a query string, e.g. https://i.imgur.com/abc.webp?foo=bar.
        private static readonly Regex InlineImageUrlRegex = new(
            @"https?://[^\s""'<>]+?\.(?:png|jpe?g|gif|webp|bmp|avif)(?:\?[^\s""'<>]*)?",
            RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        // Disqus-hosted images are served from *.disquscdn.com and often carry no file extension,
        // so match the host directly and treat any such URL as an image.
        private static readonly Regex DisqusCdnImageUrlRegex = new(
            @"https?://[a-z0-9.-]*disquscdn\.com/[^\s""'<>]+",
            RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        private static readonly Regex[] InlineMediaUrlRegexes = [InlineImageUrlRegex, DisqusCdnImageUrlRegex];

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
            var existingMedia = comment.UnsavedMedia?.ToArray() ?? Array.Empty<LegacyMedia>();
            var inlineMedia = ExtractInlineImageMedia(comment, existingMedia);
            var allMedia = inlineMedia.Length == 0 ? existingMedia : existingMedia.Concat(inlineMedia).ToArray();
            var images = allMedia.Where(x => ConvertibleMediaTypes.Contains(x.DisqusMediaType)).ToArray();
            comment.UnsavedMedia = allMedia.Where(x => x.DisqusMediaType == UnsavedMediaType).ToArray();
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

        // Some comments carry images only as a link in the body (ending .png/.jpg/.webp/...) instead of
        // as a proper media attachment. Synthesise a LegacyMedia for each such URL that isn't already
        // present so it flows through the normal conversion path and gets saved.
        private LegacyMedia[] ExtractInlineImageMedia(Comment comment, IReadOnlyCollection<LegacyMedia> existingMedia)
        {
            var message = comment.CommentBody?.Message;
            if (message is null)
            {
                return Array.Empty<LegacyMedia>();
            }

            var known = new HashSet<string>(
                existingMedia.Select(x => x.ResolvedUrl).Where(url => !string.IsNullOrEmpty(url)),
                StringComparer.OrdinalIgnoreCase);

            var discovered = new List<LegacyMedia>();
            foreach (var source in new[] { message.Formatted, message.Raw })
            {
                if (string.IsNullOrEmpty(source))
                {
                    continue;
                }

                foreach (var regex in InlineMediaUrlRegexes)
                {
                    foreach (Match match in regex.Matches(source))
                    {
                        // known doubles as the dedup set across both regexes, both message fields and all matches.
                        if (!known.Add(match.Value))
                        {
                            continue;
                        }

                        discovered.Add(new LegacyMedia
                        {
                            ProviderName = InlineMediaProvider,
                            ResolvedUrl = match.Value,
                            ThumbnailUrl = match.Value,
                            DisqusMediaType = ImageMediaType
                        });
                    }
                }
            }

            if (discovered.Count > 0)
            {
                _logger.LogInformation("🖼️ Found {Count} inline image URL(s) in comment body", discovered.Count);
            }

            return discovered.ToArray();
        }

        public async Task SaveConvertedMediaAsync(MediaConversionResult result)
        {
            var comment = JsonConvert.DeserializeObject<Comment>(result.Comment.GetRawText(), SerializerSettings);
            if (comment is null)
            {
                _logger.LogWarning("⚠️ Ignoring converted media with an empty comment");
                return;
            }

            var savedMediaList = new List<MediaWithComments>();
            foreach (var converted in result.Media)
            {
                try
                {
                    var savedMedia = await PersistConvertedMediaAsync(converted, comment);
                    savedMediaList.Add(savedMedia);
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

            // Regorings are stored before conversion finishes, so link the saved media onto them here.
            if (savedMediaList.Count > 0 && comment.IsRegorable())
            {
                await _mongoDao.SetRegoringImagesAsync(comment.CommentBody.DisqusId, savedMediaList);
            }
        }

        private async Task<MediaWithComments> PersistConvertedMediaAsync(ConvertedMedia converted, Comment comment)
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
            return savedMedia;
        }

        private void RemoveLegacyFiles(string name)
        {
            _logger.LogWarning("♻️ {Name}: Media is already saved in old format, removing...", name);
            try
            {
                File.Delete(Path.Combine(FullImagesDir, name));
                File.Delete(Path.Combine(ThumbnailsDir, $"{name}.jpg"));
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
                _logger.LogError(e, "🔗 Media unlink error");
            }
        }
    }
}
