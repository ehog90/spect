using System.Collections.Generic;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces;

public interface IUserWorkerClient
{
    /// <summary>User IDs of every user whose flagbot flag is set.</summary>
    Task<IReadOnlyList<string>> GetFlagbottedUserIdsAsync(CancellationToken cancellationToken);

    Task<List<DisqusCredential>> GetRobotsAsync(CancellationToken cancellationToken);

    /// <summary>Sends a request to the user worker. The caller owns and must dispose the response.</summary>
    Task<HttpResponseMessage> SendAsync(HttpMethod method, string relativeUri, CancellationToken cancellationToken);
}
