using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Enums;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Endpoints;

public sealed class MediaEndpoints
{
    public void Map(IEndpointRouteBuilder endpoints)
    {
        var media = endpoints.MapGroup("/api/media");

        media.MapGet("all/last", async (
                IMediaCache mediaCache,
                CancellationToken cancellationToken,
                int limit = 200,
                DateTime? before = null,
                string beforeName = null,
                string forumId = "ALL",
                ImageKind imageKind = ImageKind.ALL) =>
            {
                var results = await mediaCache.GetSavedMediaAsync(cancellationToken, null, imageKind,
                    forumId, limit, ToCursor(before, beforeName));
                return results.Select(BasicMediaInfo.FromMediaObject);
            })
            .WithName("GetSavedMediaLast")
            .WithSummary("Get the most recently saved media")
            .WithDescription("Returns saved media, optionally starting before the supplied cursor.");

        media.MapGet("all/last/stream", async (
                HttpContext context,
                IMediaCache mediaCache,
                CancellationToken cancellationToken,
                int limit = 200,
                DateTime? before = null,
                string beforeName = null,
                string forumId = "ALL",
                ImageKind imageKind = ImageKind.ALL) =>
            {
                await SseHelper.InitAsync(context.Response, cancellationToken);

                var stream = mediaCache.GetSavedMediaStreamAsync(cancellationToken, null, imageKind,
                    forumId, limit, ToCursor(before, beforeName));

                await SseHelper.WriteItemsAsync(context.Response, Project(stream), cancellationToken);
            })
            .WithName("GetSavedMediaLastStream")
            .WithSummary("Stream the most recently saved media")
            .WithDescription("Streams saved media using server-sent events.")
            .Produces(StatusCodes.Status200OK, contentType: "text/event-stream");

        media.MapGet("by-user/{userId}", async (
                string userId,
                IMongoDao mongoDao,
                CancellationToken cancellationToken,
                string forumId = "ALL",
                ImageKind imageKind = ImageKind.ALL,
                int limit = 200,
                DateTime? before = null,
                string beforeName = null) =>
            {
                var results = await mongoDao.GetSavedMediaByUserIdAsync(cancellationToken, userId, imageKind,
                    forumId, limit, ToCursor(before, beforeName));
                return results.Select(BasicMediaInfo.FromMediaObject);
            })
            .WithName("GetSavedMediaByUserId")
            .WithSummary("Get saved media for a user")
            .WithDescription("Returns a user's saved media, optionally starting before the supplied cursor.");

        media.MapGet("by-user/{userId}/stream", async (
                HttpContext context,
                string userId,
                IMongoDao mongoDao,
                CancellationToken cancellationToken,
                string forumId = "ALL",
                ImageKind imageKind = ImageKind.ALL,
                int limit = 200,
                DateTime? before = null,
                string beforeName = null) =>
            {
                await SseHelper.InitAsync(context.Response, cancellationToken);

                var stream = mongoDao.GetSavedMediaByUserIdStreamAsync(cancellationToken, userId, imageKind,
                    forumId, limit, ToCursor(before, beforeName));

                await SseHelper.WriteItemsAsync(context.Response, Project(stream), cancellationToken);
            })
            .WithName("GetSavedMediaByUserIdStream")
            .WithSummary("Stream a user's saved media")
            .WithDescription("Streams a user's saved media using server-sent events.")
            .Produces(StatusCodes.Status200OK, contentType: "text/event-stream");

        media.MapGet("{mediaName}/comments", async Task<Results<Ok<IOrderedEnumerable<Comment>>, NotFound>> (
                string mediaName,
                IMongoDao mongoDao,
                CancellationToken cancellationToken) =>
            {
                var item = await mongoDao.GetSavedMediaByIdAsync(mediaName, cancellationToken);
                return item is null
                    ? TypedResults.NotFound()
                    : TypedResults.Ok(item.Comments.OrderByDescending(comment => comment.CommentBody.Time));
            })
            .WithName("GetCommentsForSavedMedia")
            .WithSummary("Get comments for saved media")
            .WithDescription("Returns the saved media's comments ordered from newest to oldest.")
            .Produces(StatusCodes.Status404NotFound);

        media.MapPost("bulk-delete", async (
                BulkDeleteMediaRequest request,
                IMongoDao mongoDao,
                IMediaHandlerService mediaHandlerService,
                IMediaCache mediaCache,
                CancellationToken cancellationToken) =>
            {
                foreach (var mediaName in request.MediaNames)
                {
                    mediaHandlerService.UnlinkMedia(mediaName);
                    await mongoDao.RemoveSavedMediaAsync(mediaName, cancellationToken);
                    await mediaCache.RemoveFromLatestAsync(mediaName);
                }
            })
            .WithName("BulkDeleteMedia")
            .WithSummary("Delete multiple saved media items")
            .WithDescription("Unlinks and removes each media item in the request.");
    }

    private MediaCursor ToCursor(DateTime? before, string beforeName) =>
        before.HasValue ? new MediaCursor(before.Value, beforeName ?? string.Empty) : null;

    private async IAsyncEnumerable<BasicMediaInfo> Project(
        IAsyncEnumerable<MediaWithComments> source,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        await foreach (var item in source.WithCancellation(cancellationToken))
            yield return BasicMediaInfo.FromMediaObject(item);
    }
}
