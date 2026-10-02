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
