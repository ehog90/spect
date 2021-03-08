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
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class MediaHandlerService : IMediaHandlerService
    {
        private static readonly string MediaBaseDir = "/dm";
        private static readonly string FullImagesDir = Path.Combine(MediaBaseDir, "full-images");
        private static readonly string ThumbnailsDir = Path.Combine(MediaBaseDir, "thumbnails");
        private readonly HttpClient _httpClient;
        private static readonly int ThumbnailSize = 200;
        private static readonly int SavedSize = 500;
        private static readonly JpegEncoder ThumbnailJpegEncoder = new JpegEncoder();
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<MediaHandlerService> _logger;

        public MediaHandlerService(IMongoDao mongoDao, ILogger<MediaHandlerService> logger)
        {
            _mongoDao = mongoDao;
            _httpClient = new HttpClient
                {MaxResponseContentBufferSize = 20_971_520, Timeout = TimeSpan.FromSeconds(30)};
            _logger = logger;

            ThumbnailJpegEncoder.Quality = 45;
            Directory.CreateDirectory(FullImagesDir);
            Directory.CreateDirectory(ThumbnailsDir);
        }

        public async Task<CommentsAndForum> ProcessMediaForComments(CommentsAndForum commentsAndForum)
        {
            _logger.LogInformation(
                $"[{commentsAndForum.WatchedForum.Name}] processing started " +
                $"for {commentsAndForum.Comments.Count} comments");
            foreach (var commentDatAndForum in commentsAndForum.Comments)
            {
                var dataToSave = new List<Tuple<MediaWithComments, Comment>>();
                var savedMediae = new List<MediaWithComments>();
                var savedCommentMediae = commentDatAndForum.UnsavedMedia as LegacyMedia[] ??
                                         commentDatAndForum.UnsavedMedia.ToArray();
                var images = savedCommentMediae.Where(x =>
                    x.DisqusMediaType == "1" || x.DisqusMediaType == "2");
                commentDatAndForum.UnsavedMedia = savedCommentMediae.Where(x => x.DisqusMediaType == "3");
                var saveImageBlock = new ActionBlock<LegacyMedia>(async savedCommentMedia =>
                {
                    try
                    {
                        using var disqusMediaResult = await _httpClient.GetAsync(savedCommentMedia.ResolvedUrl);
                        if (disqusMediaResult.IsSuccessStatusCode)
                        {
                            var binaryResult = await disqusMediaResult.Content.ReadAsByteArrayAsync();
                            using var originalImage = Image.Load(binaryResult, out var imageFormat);
                            var (width, height, thumbnailResize) = AdjustImageSize(originalImage.Width,
                                originalImage.Height, ThumbnailSize);
                            using var thumbnail = originalImage.Clone(context => { });
                            if (thumbnailResize)
                            {
                                thumbnail.Mutate(x => x.Resize(width, height));
                            }

                            var extension = imageFormat.FileExtensions.First();
                            var newFileName = CalculateMd5(binaryResult);
                            var savedMediaInfo = new MediaWithComments
                            {
                                Author = commentDatAndForum.CommentBody.Author,
                                MediaInfo = savedCommentMedia,
                                Name = $"{newFileName}.{extension}",
                                LastTime = commentDatAndForum.CommentBody.Time,
                                LastForum = commentDatAndForum.ForumId,
                                IsAnimated = originalImage.Frames.Count() > 1,
                                Extension = extension,
                                Size = binaryResult.Length
                            };
                            dataToSave.Add(Tuple.Create(savedMediaInfo, commentDatAndForum));
                            savedMediae.Add(savedMediaInfo);
                            try
                            {
                                var thumbnailLocation = Path.Combine(ThumbnailsDir, $"{newFileName}.{extension}.jpg");
                                var fullImageLocation = Path.Combine(FullImagesDir, $"{newFileName}.{extension}");
                                var thumbnailOutStream = new FileStream(thumbnailLocation, FileMode.CreateNew);
                                await File.WriteAllBytesAsync(
                                    fullImageLocation,
                                    binaryResult);
                                thumbnail.SaveAsJpeg(thumbnailOutStream, ThumbnailJpegEncoder);
                            }
                            catch (Exception exception)
                            {
                                if (exception.Message.Contains("already exists"))
                                {
                                    _logger.LogWarning($"{newFileName}: Media is already saved.");
                                }
                                else
                                {
                                    _logger.LogError(exception.ToString());
                                }
                            }
                        }
                    }
                    catch (Exception exception)
                    {
                        _logger.LogError(exception.ToString());
                    }
                });
                await saveImageBlock.PostAllAndWait(images);
                var savedMediaBlock = new ActionBlock<Tuple<MediaWithComments, Comment>>(async data =>
                {
                    try
                    {
                        await _mongoDao.AddSavedMediaAsync(CancellationToken.None, data.Item1, data.Item2);
                    }
                    catch (Exception exception)
                    {
                        if (exception.Message.Contains("duplicate key error index"))
                        {
                            _logger.LogWarning($"{data.Item1.Name}: Media is already saved to the database.");
                        }
                    }
                });
                await savedMediaBlock.PostAllAndWait(dataToSave);
                commentDatAndForum.Images = savedMediae;
            }

            _logger.LogInformation(
                $"[{commentsAndForum.WatchedForum.Name}] processing finished for {commentsAndForum.Comments.Count} comments");
            return commentsAndForum;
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
                        var binaryResult = await disqusMediaResult.Content.ReadAsByteArrayAsync();
                        using var originalImage = Image.Load(binaryResult, out var imageFormat);
                        var (width, height, thumbnailResize) = AdjustImageSize(originalImage.Width,
                            originalImage.Height, ThumbnailSize);
                        using var thumbnail = originalImage.Clone(context => { });
                        if (thumbnailResize)
                        {
                            thumbnail.Mutate(x => x.Resize(width, height));
                        }

                        var extension = imageFormat.FileExtensions.First();
                        var newFileName = CalculateMd5(binaryResult);
                        var savedMediaInfo = new MediaWithComments
                        {
                            Author = comment.CommentBody.Author,
                            MediaInfo = savedCommentMedia,
                            Name = $"{newFileName}.{extension}",
                            LastTime = comment.CommentBody.Time,
                            LastForum = comment.ForumId,
                            IsAnimated = originalImage.Frames.Count() > 1,
                            Extension = extension,
                            Size = binaryResult.Length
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
                                binaryResult);
                            thumbnail.SaveAsJpeg(thumbnailOutStream, ThumbnailJpegEncoder);
                        }
                        catch (Exception exception)
                        {
                            if (exception.Message.Contains("already exists"))
                            {
                                _logger.LogWarning($"{newFileName}: Media is already saved.");
                            }
                            else
                            {
                                _logger.LogError(exception.ToString());
                            }
                        }
                    }
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception.ToString());
                }
            });
            await saveImageBlock.PostAllAndWait(images);
            var savedMediaBlock = new ActionBlock<Tuple<MediaWithComments, Comment>>(async data =>
            {
                try
                {
                    await _mongoDao.AddSavedMediaAsync(CancellationToken.None, data.Item1, data.Item2);
                }
                catch (Exception exception)
                {
                    if (exception.Message.Contains("duplicate key error index"))
                    {
                        _logger.LogWarning($"{data.Item1.Name}: Media is already saved to the database.");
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
                _logger.LogError(e.ToString());
            }
        }
    }
}