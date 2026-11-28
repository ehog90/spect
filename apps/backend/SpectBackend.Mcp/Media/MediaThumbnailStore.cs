using SpectBackend.Entities.Mongo;

namespace SpectBackend.Mcp.Media;

/// <summary>Reads saved media thumbnails from the shared media directory (<c>MEDIA_BASE_DIR</c>, mounted read-only).</summary>
public sealed class MediaThumbnailStore(string mediaBaseDir)
{
    private readonly string _thumbnailsDir = Path.GetFullPath(Path.Combine(mediaBaseDir, "thumbnails"));

    public static MediaThumbnailStore FromEnvironment() =>
        new(Environment.GetEnvironmentVariable("MEDIA_BASE_DIR") ?? "/dm");

    /// <summary>Returns null when the thumbnail file does not exist.</summary>
    public async Task<Thumbnail?> ReadAsync(MediaWithComments media, CancellationToken cancellationToken)
    {
        // Media saved before versioning (no Version) has a JPEG thumbnail named after the media; current media
        // keeps a WebP thumbnail under the same relative path as the full image.
        var legacy = media.Version is null;
        var relativePath = legacy ? $"{media.Name}.jpg" : media.Path;
        if (string.IsNullOrWhiteSpace(relativePath))
        {
            return null;
        }

        var fullPath = Path.GetFullPath(Path.Combine(_thumbnailsDir, relativePath));
        if (!fullPath.StartsWith(_thumbnailsDir + Path.DirectorySeparatorChar, StringComparison.Ordinal)
            || !File.Exists(fullPath))
        {
            return null;
        }

        var data = await File.ReadAllBytesAsync(fullPath, cancellationToken);
        return new Thumbnail(data, legacy ? "image/jpeg" : "image/webp");
    }
}

public sealed record Thumbnail(byte[] Data, string MimeType);
