using System.Threading.Tasks;
using SpectBackend.Entities.Microservice;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IMediaHandlerService
    {
        Task RequestConversionAsync(Comment comment);
        Task SaveConvertedMediaAsync(MediaConversionResult result);
        public void UnlinkMedia(string name);
    }
}