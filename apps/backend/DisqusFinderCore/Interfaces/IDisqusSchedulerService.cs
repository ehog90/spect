using System;
using System.Threading.Tasks;

namespace DisqusFinderCore.Interfaces
{
    public interface IDisqusSchedulerService
    {
        Task GetCommentsForCustomPeriod(TimeSpan timeSpan);
    }
}