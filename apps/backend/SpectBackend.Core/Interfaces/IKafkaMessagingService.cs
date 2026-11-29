using System.Threading.Tasks;

namespace SpectBackend.Interfaces
{
    public interface IKafkaMessagingService
    {
        /// <summary>Publishes a message as JSON. Failures are logged, not thrown.</summary>
        /// <returns><c>true</c> if Kafka acknowledged the message, <c>false</c> if publishing failed.</returns>
        Task<bool> PublishAsync<T>(string topic, T message);
    }
}