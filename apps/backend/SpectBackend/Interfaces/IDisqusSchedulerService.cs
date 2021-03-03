using System;
using System.Threading.Tasks;

namespace SpectBackend.Interfaces
{
    public interface IDisqusSchedulerService
    {
        Task GetCommentsForCustomPeriod(TimeSpan timeSpan);
    }
}