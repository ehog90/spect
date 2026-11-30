using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;
using MongoDB.Bson;

namespace SpectBackend.Chat;

/// <summary>JSON of the chat's HTTP API, also used for the answers stored with a conversation.</summary>
public static class ChatJson
{
    /// <summary>Same JSON as the Spect API (camelCase, enums as strings), minus Mongo ObjectIds, which mean nothing to clients.</summary>
    public static JsonSerializerOptions Options { get; } = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
        MaxDepth = 512,
        TypeInfoResolver = new DefaultJsonTypeInfoResolver
        {
            Modifiers =
            {
                typeInfo =>
                {
                    foreach (var property in typeInfo.Properties.Where(p => p.PropertyType == typeof(ObjectId)).ToList())
                    {
                        typeInfo.Properties.Remove(property);
                    }
                }
            }
        }
    };
}
