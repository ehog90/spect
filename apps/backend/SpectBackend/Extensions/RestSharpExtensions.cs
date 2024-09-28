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