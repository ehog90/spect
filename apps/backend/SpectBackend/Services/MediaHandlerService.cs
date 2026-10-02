using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats;
using SixLabors.ImageSharp.Formats.Webp;
using SixLabors.ImageSharp.Processing;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class MediaHandlerService : IMediaHandlerService
    {
        private static readonly string MediaBaseDir = Environment.GetEnvironmentVariable("MEDIA_BASE_DIR") ?? "/dm";
        private static readonly string FullImagesDir = Path.Combine(MediaBaseDir, "full-images");
        private static readonly string ThumbnailsDir = Path.Combine(MediaBaseDir, "thumbnails");
        private readonly HttpClient _httpClient;
        private static readonly int ThumbnailSizeAnimated = 150;
        private static readonly int ThumbnailSize = 200;
        private static readonly int FullImageSize = 1000;
        private static readonly string FullImageExtension = "webp";

        private static readonly WebpEncoder ThumbnailWebpEncoder =
            new() { Quality = 45, Method = WebpEncodingMethod.Fastest };

        private static readonly WebpEncoder ThumbnailWebpEncoderAnimated =
            new()
            {
                Quality = 45, Method = WebpEncodingMethod.Fastest,
                TransparentColorMode = TransparentColorMode.Preserve, FilterStrength = 0
            };

        private static readonly WebpEncoder FullImageWebpConverter =
            new() { Quality = 60, Method = WebpEncodingMethod.BestQuality };

        private static readonly WebpEncoder FullImageWebpConverterAnimated =
            new()
            {
                Quality = 45, Method = WebpEncodingMethod.BestQuality,
                TransparentColorMode = TransparentColorMode.Preserve, FilterStrength = 0
            };

        private readonly IMongoDao _mongoDao;
        private readonly IKafkaMessagingService _kafkaMessagingService;
        private readonly ILogger<MediaHandlerService> _logger;
        private const string SavedMediaTopic = "saved_media";

        private WebpEncoder GetWebpEncoder(Image image, bool thumb = false)
        {
            if (thumb)
            {
                if (image.IsAnimated())
                {
                    return ThumbnailWebpEncoderAnimated;
                }

                return ThumbnailWebpEncoder;
            }

            if (image.IsAnimated())
            {
                return FullImageWebpConverterAnimated;
            }

            return FullImageWebpConverter;
        }

        private int GetMaximumSize(Image image, bool thumb = false)
        {
            if (thumb)
            {
                if (image.IsAnimated())
                {
                    return ThumbnailSizeAnimated;
                }

                return ThumbnailSize;
            }

            return FullImageSize;
        }

        public MediaHandlerService(IMongoDao mongoDao, IKafkaMessagingService kafkaMessagingService,
            ILogger<MediaHandlerService> logger)
        {
            _mongoDao = mongoDao;
            _kafkaMessagingService = kafkaMessagingService;
            _httpClient = new HttpClient
                { MaxResponseContentBufferSize = 20_971_520, Timeout = TimeSpan.FromSeconds(30) };
            _logger = logger;
            Directory.CreateDirectory(FullImagesDir);
            Directory.CreateDirectory(ThumbnailsDir);
        }

        public async Task<Comment> ProcessMediaForComment(Comment comment)
        {
            var dataToSave = new List<Tuple<MediaWithComments, Comment>>();
            var savedMediae = new List<MediaWithComments>();
            var savedCommentMediae = comment.UnsavedMedia as LegacyMedia[] ??
                                     comment.UnsavedMedia.ToArray();
            var images = savedCommentMediae.Where(x =>
                x.DisqusMediaType == "1" || x.DisqusMediaType == "2");
            comment.UnsavedMedia = savedCommentMediae.Where(x => x.DisqusMediaType == "3");

            async Task SaveImageAsync(LegacyMedia savedCommentMedia)
            {
                try
                {
                    using var disqusMediaResult = await _httpClient.GetAsync(savedCommentMedia.ResolvedUrl);
                    if (disqusMediaResult.IsSuccessStatusCode)
                    {
                        var imageBytes = await disqusMediaResult.Content.ReadAsByteArrayAsync();
                        var imageFormat = Image.DetectFormat(imageBytes);
                        var extension = imageFormat.FileExtensions.First();

                        var fileNameWithMd5 = imageBytes.CalculateMd5();
                        var fullNameWithMd5 = $"{fileNameWithMd5}.{extension}";
                        var alreadySavedWithMd5 = await _mongoDao.GetSavedMediaByIdAsync(fullNameWithMd5);
                        if (alreadySavedWithMd5 is { Version: null })
                        {
                            var fullPicLoc = Path.Join(FullImagesDir, alreadySavedWithMd5.Name);
                            var thumbLoc = Path.Join(ThumbnailsDir, $"{alreadySavedWithMd5.Name}.jpg");
                            _logger.LogWarning("♻️ {NewFileName}: Media is already saved in old format, removing...",
                                fullPicLoc);
                            try
                            {
                                File.Delete(fullPicLoc);
                                File.Delete(thumbLoc);
                            }
                            catch (Exception exception)
                            {
                                _logger.LogWarning(exception, "🗑️ {NewFileName}: Unable to delete legacy media",
                                    fullPicLoc);
                            }

                            await _mongoDao.RemoveSavedMediaAsync(fullNameWithMd5, CancellationToken.None);
                        }

                        using var originalImage = Image.Load(imageBytes);
                        var (width, height, thumbnailResize) = AdjustImageSize(originalImage.Width,
                            originalImage.Height, GetMaximumSize(originalImage, true));
                        var (fullImageWidth, fullImageHeight, fullImageResize) = AdjustImageSize(originalImage.Width,
                            originalImage.Height, GetMaximumSize(originalImage));
                        // Resize while cloning to avoid holding a second full-size copy.
                        using var thumbnail = originalImage.Clone(context =>
                        {
                            if (thumbnailResize)
                            {
                                context.Resize(width, height);
                            }
                        });

                        if (fullImageResize)
                        {
                            originalImage.Mutate(x => x.Resize(fullImageWidth, fullImageHeight));
                        }

                        var shaName = imageBytes.CalculateSha256();
                        var pathWithoutFileName = shaName.GenerateFolderStructureFromString();
                        var newPath = Path.Join(pathWithoutFileName, shaName);
                        Directory.CreateDirectory(Path.Combine(ThumbnailsDir, pathWithoutFileName));
                        Directory.CreateDirectory(Path.Combine(FullImagesDir, pathWithoutFileName));
                        var savedMediaInfo = new MediaWithComments
                        {
                            Author = comment.CommentBody.Author,
                            Checksum = shaName,
                            Version = 2,
                            MediaInfo = savedCommentMedia,
                            Name = $"{shaName}.{FullImageExtension}",
                            Path = $"{newPath}.{FullImageExtension}",
                            LastTime = comment.CommentBody.Time,
                            LastForum = comment.ForumId,
                            IsAnimated = originalImage.Frames.Count > 1,
                            Extension = FullImageExtension,
                            Comments = alreadySavedWithMd5?.Comments ?? Array.Empty<Comment>()
                        };
                        try
                        {
                            var thumbnailLocation = Path.Combine(ThumbnailsDir, $"{newPath}.{FullImageExtension}");
                            var fullImageLocation = Path.Combine(FullImagesDir, $"{newPath}.{FullImageExtension}");
                            if (File.Exists(thumbnailLocation))
                            {
                                File.Delete(thumbnailLocation);
                            }

                            if (File.Exists(fullImageLocation))
                            {
                                File.Delete(fullImageLocation);
                            }

                            using var thumbnailOutStream = new FileStream(thumbnailLocation, FileMode.CreateNew);
                            using var fullImageOutStream = new FileStream(fullImageLocation, FileMode.CreateNew);
                            await originalImage.SaveAsync(fullImageOutStream, GetWebpEncoder(originalImage));
                            await thumbnail.SaveAsync(thumbnailOutStream, GetWebpEncoder(thumbnail, true));
                            var fileInfo = new FileInfo(fullImageLocation);
                            savedMediaInfo.Size = fileInfo.Length;
                        }
                        catch (Exception exception)
                        {
                            if (exception.Message.Contains("already exists"))
                            {
                                _logger.LogWarning("📁 {NewFileName}: Media is already saved", newPath);
                            }
                            else
                            {
                                _logger.LogError(exception, "❌ Media processing error (single)");
                            }
                        }

                        dataToSave.Add(Tuple.Create(savedMediaInfo, comment));
                        savedMediae.Add(savedMediaInfo);
                    }
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception, "💥 Media processing error");
                }
            }

            foreach (var image in images)
            {
                await SaveImageAsync(image);
            }

            foreach (var (mediaWithComments, commentToProcess) in dataToSave)
            {
                try
                {
                    var savedMedia = await _mongoDao.AddSavedMediaAsync(CancellationToken.None, mediaWithComments,
                        commentToProcess);
                    await _kafkaMessagingService.PublishAsync(SavedMediaTopic,
                        BasicMediaInfo.FromMediaObject(savedMedia));
                }
                catch (Exception exception)
                {
                    if (exception.Message.Contains("duplicate key error index"))
                    {
                        _logger.LogWarning("🔁 {Name}: Media is already saved to the database", mediaWithComments.Name);
                    }
                    else
                    {
                        _logger.LogError(exception, "🚫 {Name}: Failed to persist media", mediaWithComments.Name);
                    }
                }
            }

            comment.Images = savedMediae;
            return comment;
        }

        private Tuple<int, int, bool> AdjustImageSize(int originalWidth, int originalHeight, int maxWidthHeight)
        {
            int width, height;
            var resize = originalWidth > maxWidthHeight ||
                         originalHeight > maxWidthHeight;
            if (originalHeight > maxWidthHeight &&
                originalWidth > maxWidthHeight)
            {
                width = maxWidthHeight;
                height = 0;
            }
            else if (originalHeight <= maxWidthHeight && originalWidth > maxWidthHeight)
            {
                width = maxWidthHeight;
                height = 0;
            }
            else
            {
                width = 0;
                height = maxWidthHeight;
            }

            return Tuple.Create(width, height, resize);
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