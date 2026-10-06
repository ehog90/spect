using System.Collections.Generic;
using System.Text.Json;

namespace SpectBackend.Entities.Microservice
{
    // The comment travels as opaque JSON and is echoed back by the converter.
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
}
