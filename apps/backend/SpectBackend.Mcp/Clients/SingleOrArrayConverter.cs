using System.Text.Json;
using System.Text.Json.Serialization;

namespace SpectBackend.Mcp.Clients;

/// <summary>Reads a JSON list from either an array or a single object.</summary>
public sealed class SingleOrArrayConverter<T> : JsonConverter<List<T>>
{
    public override List<T> Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.StartArray)
        {
            return JsonSerializer.Deserialize<List<T>>(ref reader, options) ?? [];
        }

        if (reader.TokenType == JsonTokenType.Null)
        {
            return [];
        }

        var item = JsonSerializer.Deserialize<T>(ref reader, options);
        return item is null ? [] : [item];
    }

    public override void Write(Utf8JsonWriter writer, List<T> value, JsonSerializerOptions options)
    {
        JsonSerializer.Serialize(writer, value, options);
    }
}
