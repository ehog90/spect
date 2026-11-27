using System.ComponentModel;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;
using SpectBackend.Mcp.Media;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class ImageTools(SpectApiClient spectApi, MediaThumbnailStore thumbnails)
{
    private const int MaxImages = 10;

    [McpServerTool(Name = "get_comment_images", Title = "Get comment images", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the pictures attached to a comment as small thumbnails (at most about 200 px, never the full-size image), returned as image content. Each image is preceded by a text line with its name. Returns a text note when the comment has no saved images. Comments with images have a non-zero ImageCount. Fails when the comment does not exist.")]
    public async Task<CallToolResult> GetCommentImages(
        [Description("Disqus comment ID (the DisqusId of a comment returned by another tool).")] string commentId,
        CancellationToken cancellationToken = default)
    {
        var comment = await spectApi.GetCommentAsync(commentId, cancellationToken)
                      ?? throw new ArgumentException($"No comment with ID {commentId}.");
        var images = comment.Images ?? [];
        var content = new List<ContentBlock>();
        if (images.Count == 0)
        {
            content.Add(new TextContentBlock { Text = "The comment has no saved images." });
            return new CallToolResult { Content = content };
        }

        foreach (var (image, index) in images.Take(MaxImages).Select((image, index) => (image, index + 1)))
        {
            var kind = image.IsAnimated ? "animated" : "static";
            var thumbnail = await thumbnails.ReadAsync(image, cancellationToken);
            if (thumbnail is null)
            {
                content.Add(new TextContentBlock { Text = $"Image {index} ({image.Name}, {kind}): thumbnail unavailable." });
                continue;
            }

            content.Add(new TextContentBlock { Text = $"Image {index} ({image.Name}, {kind}) thumbnail:" });
            content.Add(ImageContentBlock.FromBytes(thumbnail.Data, thumbnail.MimeType));
        }

        if (images.Count > MaxImages)
        {
            content.Add(new TextContentBlock { Text = $"Only the first {MaxImages} of {images.Count} images are shown." });
        }

        return new CallToolResult { Content = content };
    }

    [McpServerTool(Name = "get_user_images", UseStructuredContent = true, Title = "Get user's last pictures",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the pictures (images and GIFs) a user posted most recently, newest first. Returns the picture details only, not the pictures: you cannot see them, but a client can load and show them by Name and Path. Use get_comment_images to look at the pictures of a comment. Returns an empty list when the user has no saved pictures.")]
    public async Task<IReadOnlyList<MediaDto>> GetUserImages(
        [Description("Disqus user ID. Use search_users to find it when only a name is known.")] string userId,
        [Description("Maximum number of pictures (1-50, default 12).")] int limit = 12,
        [Description("Which pictures: all (default), static (still images) or animated (GIFs).")] string kind = "all",
        [Description("Only pictures posted in this Disqus forum ID. Omit for all forums.")] string? forumId = null,
        CancellationToken cancellationToken = default)
    {
        var imageKind = kind.Trim().ToLowerInvariant() switch
        {
            "all" or "" => "ALL",
            "static" => "STATIC",
            "animated" => "ANIMATED",
            _ => throw new ArgumentException("kind must be all, static or animated.")
        };
        var media = await spectApi.GetUserMediaAsync(userId, imageKind, forumId, Math.Clamp(limit, 1, 50),
            cancellationToken);
        return media.Select(MediaDto.From).ToList();
    }
}
