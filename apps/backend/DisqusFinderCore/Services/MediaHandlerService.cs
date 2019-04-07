using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Reactive.Subjects;
using System.Security.Cryptography;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using RestSharp;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats.Jpeg;
using SixLabors.ImageSharp.Processing;

namespace DisqusFinderCore.Services
{
    public class MediaHandlerService : IMediaHandlerService
    {
        private static readonly string FullImagesDir = "./downloaded-media/full-images";
        private static readonly string ThumbnailsDir = "./downloaded-media/thumbnails";
        private static readonly HttpClient HttpClient = new HttpClient();
        private static readonly int THUMBNAIL_SIZE = 200;
        private static readonly int SAVED_SIZE = 500;
        private static readonly JpegEncoder ThumbnailJpegEncoder = new JpegEncoder();
        private readonly IMongoDao _mongoDao;

        public MediaHandlerService(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
            ThumbnailJpegEncoder.Quality = 45;
            Directory.CreateDirectory(FullImagesDir);
            Directory.CreateDirectory(ThumbnailsDir);
        }

        public async Task<CommentsAndForum> ProcessMediaForComments(CommentsAndForum commentsAndForum)
        {
            Console.WriteLine(
                $"[MediaHandlerService] [{commentsAndForum.WatchedForum.Name}] processing started for {commentsAndForum.Comments.Count} comments");
            foreach (var commentDatAndForum in commentsAndForum.Comments)
            {
                var dataToSave = new List<Tuple<MediaWithComments, Comment>>();
                var savedMediae = new List<MediaWithComments>();
                var savedCommentMediae = commentDatAndForum.UnsavedMedia as LegacyMedia[] ??
                                         commentDatAndForum.UnsavedMedia.ToArray();
                var imageTypes = savedCommentMediae.Where(x =>
                    x.DisqusMediaType == "1" || x.DisqusMediaType == "2");
                commentDatAndForum.UnsavedMedia = savedCommentMediae.Where(x => x.DisqusMediaType == "3");
                foreach (var savedCommentMedia in imageTypes)
                {
                    try
                    {
                        using (var disqusMediaResult = await HttpClient.GetAsync(savedCommentMedia.ResolvedUrl))
                        {
                            if (disqusMediaResult.IsSuccessStatusCode)
                            {
                                var binaryResult = await disqusMediaResult.Content.ReadAsByteArrayAsync();
                                using (var originalImage = Image.Load(binaryResult, out var imageFormat))
                                {
                                    var (width, height, thumbnailResize) = AdjustImageSize(originalImage.Width,
                                        originalImage.Height, THUMBNAIL_SIZE);

                                    using (var newImage = originalImage.Clone())
                                    {
                                        if (thumbnailResize)
                                        {
                                            newImage.Mutate(x => x.Resize(width, height));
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
                                        var thumbnailOutStream = new FileStream(
                                            $"{ThumbnailsDir}/{newFileName}.{extension}.jpg",
                                            FileMode.CreateNew);
                                        
                                        
                                        await File.WriteAllBytesAsync(
                                            $"{FullImagesDir}/{newFileName}.{extension}",
                                            binaryResult);
                                        
                                        
                                        newImage.SaveAsJpeg(thumbnailOutStream, ThumbnailJpegEncoder);
                                    }
                                }
                            }
                        }
                    }
                    catch (Exception exception)
                    {
                        Console.Error.WriteLine(exception);
                    }
                }

                commentDatAndForum.Images = savedMediae;
                foreach (var data in dataToSave)
                {
                    _mongoDao.AddSavedMedia(data.Item1, data.Item2);
                }
            }

            Console.WriteLine(
                $"[MediaHandlerService] [{commentsAndForum.WatchedForum.Name}] processing finished for {commentsAndForum.Comments.Count} comments");
            return commentsAndForum;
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
            using (var md5 = MD5.Create())
            {
                var hash = md5.ComputeHash(bytes);
                return BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant();
            }
        }
    }
}