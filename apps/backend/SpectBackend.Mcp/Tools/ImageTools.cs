using System.ComponentModel;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using SpectBackend.Interfaces;
using SpectBackend.Mcp.Media;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class ImageTools(IMongoDao mongoDao, MediaThumbnailStore thumbnails)
{
    private const int MaxImages = 10;

    [McpServerTool(Name = "get_comment_images", Title = "Get comment images", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the pictures attached to a comment as small thumbnails (at most about 200 px, never the full-size image), returned as image content. Each image is preceded by a text line with its name. Returns a text note when the comment has no saved images. Comments with images have a non-zero ImageCount. Fails when the comment does not exist.")]
    public async Task<CallToolResult> GetCommentImages(
        [Description("Disqus comment ID (the DisqusId of a comment returned by another tool).")] string commentId,
        CancellationToken cancellationToken = default)
    {
        var comment = await mongoDao.GetCommentAsync(commentId, cancellationToken)
                      ?? throw new ArgumentException($"No comment with ID {commentId}.");
        var images = comment.Images?.ToList() ?? [];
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
}
