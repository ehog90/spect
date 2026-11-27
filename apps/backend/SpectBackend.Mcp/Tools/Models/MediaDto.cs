using System.ComponentModel;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[Description("A saved picture (image or GIF) posted in comments. The picture itself is not included; clients that show it load it by Name and Path.")]
public sealed record MediaDto(
    [property: Description("Media name: the ID of the picture.")]
    string? Name,
    [property: Description("Disqus user ID of the user who first posted the picture.")]
    string? AuthorId,
    [property: Description("True for an animated picture (GIF), false for a still image.")]
    bool IsAnimated,
    [property: Description("When the picture was last posted, ISO 8601.")]
    DateTime LastTime,
    [property: Description("Original URL of the picture, when known.")]
    string? ResolvedUrl,
    [property: Description("Disqus forum ID where the picture was last posted.")]
    string? LastForum,
    [property: Description("Number of saved comments that contain the picture.")]
    int CommentsCount,
    [property: Description("File size in bytes.")]
    long Size,
    [property: Description("Disqus user ID of the user who last posted the picture.")]
    string? LastUserId,
    [property: Description("Disqus username of the user who last posted the picture.")]
    string? LastUserName,
    [property: Description("Storage format version; null for pictures saved before versioning.")]
    float? Version,
    [property: Description("Relative storage path of the picture.")]
    string? Path)
{
    public static MediaDto From(ApiMediaInfo media) => new(media.Name, media.AuthorId, media.IsAnimated,
        media.LastTime, media.ResolvedUrl, media.LastForum, media.CommentsCount, media.Size, media.LastUserId,
        media.LastUserName, media.Version, media.Path);
}
