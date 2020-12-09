using System;
using System.Threading;
using System.Threading.Tasks;
using RestSharp;

namespace DisqusFinderCore.Extensions
{
    public static class RestSharpExtensions
    {
        public static async Task<IRestResponse<T>> ExecuteWithRetryAsync<T>(this RestClient restClient,
            IRestRequest request,
            TimeSpan? waitingTime = null,
            int retryCount = 5,
            CancellationToken cancellationToken = default)
        {
            IRestResponse<T> response;
            var success = false;
            var time = waitingTime ?? TimeSpan.FromSeconds(5);
            do
            {
                response = await restClient.ExecuteAsync<T>(request, cancellationToken);
                if (response.IsSuccessful)
                {
                    return response;
                }

                --retryCount;
                await Task.Delay(time, cancellationToken);
            } while (success && retryCount > 0);

            return response;
        }
    }
}