using System.Text.Json;

namespace SpectMediaConverter;

// The comment is opaque to the converter and is echoed back unchanged.
public record MediaConversionRequest(JsonElement Comment, List<string> MediaUrls);

public record ConvertedMedia(
    string SourceUrl,
    string LegacyName,
    string Name,
    string Path,
    string Checksum,
    long Size,
    bool IsAnimated,
    string Extension);

public record MediaConversionResult(JsonElement Comment, List<ConvertedMedia> Media);

// Kept in sync with SpectBackend's TickEvent wire format (camelCase, enum as string).
public record MediaTick(
    string EventType,
    string MediaName,
    string SourceUrl,
    string? ThreadId = null,
    string? CommentId = null,
    int? VoteDirection = null)
{
    public const string MediaEventType = "MEDIA";
}
