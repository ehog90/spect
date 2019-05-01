using System.Threading.Tasks;

namespace DisqusFinderCore.Interfaces
{
    public interface ICommentEventsClient
    {
        Task NewMessage(string str);
    }
}