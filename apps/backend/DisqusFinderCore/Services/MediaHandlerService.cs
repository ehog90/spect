using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Reactive.Subjects;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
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
        private static readonly JpegEncoder JpegEncoder = new JpegEncoder();
        private readonly IMongoDAO _mongoDao;

        public MediaHandlerService(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
            JpegEncoder.Quality = 45;
            new Subject<Comment>();
            Directory.CreateDirectory(FullImagesDir);
            Directory.CreateDirectory(ThumbnailsDir);
        }

        public async Task<List<CommentAndForum>> ProcessMediaForComments(List<CommentAndForum> commentsData)
        {
            Console.WriteLine($"[MediaHandlerService] processing started for {commentsData.Count} comments");
            foreach (var commentDatAndForum in commentsData)
            {
                var dataToSave = new List<Tuple<Media, Comment>>();
                var savedMediae = new List<Media>();
                var savedCommentMediae = commentDatAndForum.Comment.UnsavedMedia as LegacyMedia[] ?? commentDatAndForum.Comment.UnsavedMedia.ToArray();
                var imageTypes = savedCommentMediae.Where(x =>
                    x.DisqusMediaType == "1" || x.DisqusMediaType == "2");
                commentDatAndForum.Comment.UnsavedMedia = savedCommentMediae.Where(x => x.DisqusMediaType == "3");
                foreach (var savedCommentMedia in imageTypes)
                {
                    using (var disqusMediaResult = await HttpClient.GetAsync(savedCommentMedia.ResolvedUrl))
                    {
                        if (disqusMediaResult.IsSuccessStatusCode)
                            try
                            {
                                var binaryResult = await disqusMediaResult.Content.ReadAsByteArrayAsync();
                                using (var originalImage = Image.Load(binaryResult, out var imageFormat))
                                {
                                    int width;
                                    int height;
                                    var resize = originalImage.Width > THUMBNAIL_SIZE ||
                                                 originalImage.Height > THUMBNAIL_SIZE;
                                    if (originalImage.Height > THUMBNAIL_SIZE &&
                                        originalImage.Width > THUMBNAIL_SIZE)
                                    {
                                        width = THUMBNAIL_SIZE;
                                        height = 0;
                                    }
                                    else if (originalImage.Height <= 200 && originalImage.Width > 200)
                                    {
                                        width = THUMBNAIL_SIZE;
                                        height = 0;
                                    }
                                    else
                                    {
                                        width = 0;
                                        height = THUMBNAIL_SIZE;
                                    }

                                    using (var newImage = originalImage.Clone())
                                    {
                                        if (resize)
                                        {
                                            newImage.Mutate(x => x.Resize(width, height));
                                        }
                                        
                                        
                                        var extension = imageFormat.FileExtensions.First();
                                        var newFileName = CalculateMd5(binaryResult);
                                        var savedMediaInfo = new Media
                                        {
                                            Author = commentDatAndForum.Comment.CommentBody.Author,
                                            MediaInfo = savedCommentMedia,
                                            Name = $"{newFileName}.{extension}",
                                            LastTime = commentDatAndForum.Comment.CommentBody.Time,
                                            LastForum = commentDatAndForum.Comment.ForumId,
                                            IsAnimated = originalImage.Frames.Count() > 1,
                                            Extension = extension,
                                            Size = binaryResult.Length
                                        };
                                        dataToSave.Add(Tuple.Create(savedMediaInfo,commentDatAndForum.Comment));
                                        savedMediae.Add(savedMediaInfo);
                                        var outputStream = new FileStream(
                                            $"{ThumbnailsDir}/{newFileName}.{extension}.jpg",
                                            FileMode.CreateNew);
                                        await File.WriteAllBytesAsync(
                                            $"{FullImagesDir}/{newFileName}.{extension}",
                                            binaryResult);
                                        newImage.SaveAsJpeg(outputStream, JpegEncoder);
                                    }
                                }
                            }
                            catch (Exception exception)
                            {
                                Console.Error.WriteLine(exception);
                            }
                    }
                }
                commentDatAndForum.Comment.Images = savedMediae;
                foreach (var data in dataToSave)
                {
                    _mongoDao.AddSavedMedia(data.Item1, data.Item2);
                }
            }
            Console.WriteLine($"[MediaHandlerService] processing finished for {commentsData.Count} comments");
            return commentsData;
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