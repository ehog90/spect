using System;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;

namespace DisqusFinderCore.Interfaces
{
    public interface IDisqusSchedulerService
    {
        Task GetCommentsForCustomPeriod(TimeSpan timeSpan);
        void OnNewCommentsReceivedP(CommentsAndForum commentsData);
    }
}