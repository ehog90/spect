using System.Threading.Tasks;

namespace SpectBackend.Interfaces
{
    public interface IKafkaMessagingService
    {
        Task PublishAsync<T>(string topic, T message);
    }
}