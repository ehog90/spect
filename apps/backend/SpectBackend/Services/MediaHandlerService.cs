using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using System.Threading.Tasks.Dataflow;
using Microsoft.Extensions.Logging;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats.Jpeg;
using SixLabors.ImageSharp.Processing;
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
        private static readonly int ThumbnailSize = 200;
        private static readonly JpegEncoder ThumbnailJpegEncoder = new() {Quality = 45};
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<MediaHandlerService> _logger;

        public MediaHandlerService(IMongoDao mongoDao, ILogger<MediaHandlerService> logger)
        {
            _mongoDao = mongoDao;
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
            var saveImageBlock = new ActionBlock<LegacyMedia>(async savedCommentMedia =>
            {
                try
                {
                    using var disqusMediaResult = await _httpClient.GetAsync(savedCommentMedia.ResolvedUrl);
                    if (disqusMediaResult.IsSuccessStatusCode)
                    {
                        var imageBytes = await disqusMediaResult.Content.ReadAsByteArrayAsync();
                        var imageFormat =  Image.DetectFormat(imageBytes);
                        using var originalImage =   Image.Load(imageBytes);
                        var (width, height, thumbnailResize) = AdjustImageSize(originalImage.Width,
                            originalImage.Height, ThumbnailSize);
                        using var thumbnail = originalImage.Clone(context => { });
                        if (thumbnailResize)
                        {
                            thumbnail.Mutate(x => x.Resize(width, height));
                        }
                        var extension = imageFormat.FileExtensions.First();
                        var newFileName = CalculateMd5(imageBytes);
                        var savedMediaInfo = new MediaWithComments
                        {
                            Author = comment.CommentBody.Author,
                            MediaInfo = savedCommentMedia,
                            Name = $"{newFileName}.{extension}",
                            LastTime = comment.CommentBody.Time,
                            LastForum = comment.ForumId,
                            IsAnimated = originalImage.Frames.Count() > 1,
                            Extension = extension,
                            Size = imageBytes.Length
                        };
                        dataToSave.Add(Tuple.Create(savedMediaInfo, comment));
                        savedMediae.Add(savedMediaInfo);
                        try
                        {
                            var thumbnailLocation = Path.Combine(ThumbnailsDir, $"{newFileName}.{extension}.jpg");
                            var fullImageLocation = Path.Combine(FullImagesDir, $"{newFileName}.{extension}");
                            var thumbnailOutStream = new FileStream(thumbnailLocation, FileMode.CreateNew);
                            await File.WriteAllBytesAsync(
                                fullImageLocation,
                                imageBytes);
                            await thumbnail.SaveAsJpegAsync(thumbnailOutStream, ThumbnailJpegEncoder);
                        }
                        catch (Exception exception)
                        {
                            if (exception.Message.Contains("already exists"))
                            {
                                _logger.LogWarning("{NewFileName}: Media is already saved", newFileName);
                            }
                            else
                            {
                                _logger.LogError("Media processing error (single): {Exception}", exception);
                            }
                        }
                    }
                }
                catch (Exception exception)
                {
                    _logger.LogError("Media processing error: {Exception}", exception);
                }
            });
            await saveImageBlock.PostAllAndWait(images);
            var savedMediaBlock = new ActionBlock<Tuple<MediaWithComments, Comment>>(async data =>
            {
                var (mediaWithComments, commentToProcess) = data;
                try
                {
                    await _mongoDao.AddSavedMediaAsync(CancellationToken.None, mediaWithComments, commentToProcess);
                }
                catch (Exception exception)
                {
                    if (exception.Message.Contains("duplicate key error index"))
                    {
                        _logger.LogWarning("{Name}: Media is already saved to the database", mediaWithComments.Name);
                    }
                }
            });
            await savedMediaBlock.PostAllAndWait(dataToSave);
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

        private static string CalculateMd5(byte[] bytes)
        {
            using var md5 = MD5.Create();
            var hash = md5.ComputeHash(bytes);
            return BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant();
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
                _logger.LogError("Media unlink error: {E}", e);
            }
        }
    }
}