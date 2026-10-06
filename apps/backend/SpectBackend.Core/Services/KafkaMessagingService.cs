using System;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using Confluent.Kafka;
using Microsoft.Extensions.Logging;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class KafkaMessagingService : IKafkaMessagingService, IDisposable
    {
        private static readonly JsonSerializerOptions SerializerOptions = CreateSerializerOptions();
        private readonly IProducer<Null, string> _producer;
        private readonly ILogger<KafkaMessagingService> _logger;

        private static JsonSerializerOptions CreateSerializerOptions()
        {
            var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
            options.Converters.Add(new JsonStringEnumConverter());
            return options;
        }

        public KafkaMessagingService(ILogger<KafkaMessagingService> logger)
        {
            _logger = logger;
            var bootstrapServers = Environment.GetEnvironmentVariable("KAFKA_BOOTSTRAP_SERVERS")
                                   ?? "localhost:9094";
            _producer = new ProducerBuilder<Null, string>(new ProducerConfig
            {
                BootstrapServers = bootstrapServers
            }).Build();
            _logger.LogInformation("Kafka producer configured for {KafkaBootstrapServers}", bootstrapServers);
        }

        public async Task PublishAsync<T>(string topic, T message)
        {
            try
            {
                var json = JsonSerializer.Serialize(message, SerializerOptions);
                await _producer.ProduceAsync(topic, new Message<Null, string> { Value = json });
            }
            catch (Exception exception)
            {
                _logger.LogError(exception, "Failed to publish message to Kafka topic {KafkaTopic}", topic);
            }
        }

        public void Dispose()
        {
            _producer.Dispose();
        }
    }
}