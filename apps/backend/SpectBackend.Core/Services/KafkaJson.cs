using System.Text.Json;
using System.Text.Json.Serialization;

namespace SpectBackend.Services
{
    /// <summary>JSON settings shared by Kafka producers and consumers of the .NET services, so messages round-trip.</summary>
    public static class KafkaJson
    {
        public static readonly JsonSerializerOptions Options = Create();

        private static JsonSerializerOptions Create()
        {
            var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
            options.Converters.Add(new JsonStringEnumConverter());
            return options;
        }
    }
}
