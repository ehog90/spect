using System;
using System.Threading;
using System.Threading.Tasks;
using RestSharp;

namespace SpectBackend.Extensions
{
    public static class RestSharpExtensions
    {
        public static async Task<RestResponse<T>> ExecuteWithRetryAsync<T>(this RestClient restClient,
            RestRequest request,
            TimeSpan? waitingTime = null,
            int retryCount = 5,
            CancellationToken cancellationToken = default)
        {
            RestResponse<T> response;
            var time = waitingTime ?? TimeSpan.FromSeconds(5);
            do
            {
                response = await restClient.ExecuteAsync<T>(request, cancellationToken);
                if (response.IsSuccessful)
                {
                    return response;
                }

                --retryCount;
                if (retryCount > 0)
                {
                    await Task.Delay(time, cancellationToken);
                }
            } while (retryCount > 0);

            return response;
        }

        public static bool IsSuccessfulAndHasData<T>(this RestResponse<T> response)
        {
            return response.IsSuccessful && response.Data != null;
        }

        public static RestRequest WithTimeout(this RestRequest request, int timeout)
        {
            request.Timeout = TimeSpan.FromSeconds(timeout);
            return request;
        }
    }
}