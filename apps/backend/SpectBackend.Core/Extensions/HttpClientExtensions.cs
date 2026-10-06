using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using Newtonsoft.Json;

namespace SpectBackend.Extensions
{
    public static class HttpClientExtensions
    {
        public static async Task<object> PostJsonAsync<T>(this HttpClient httpClient, string url, object body,
            IEnumerable<Tuple<string, string>> headers = null)
        {
            var requestMessage = new HttpRequestMessage(HttpMethod.Post, url);
            requestMessage.Content =
                new StringContent(JsonConvert.SerializeObject(body), Encoding.UTF8, "application/json");
            if (headers != null)
                foreach (var header in headers)
                    requestMessage.Headers.TryAddWithoutValidation(header.Item1, header.Item2);


            var response = await httpClient.SendAsync(requestMessage);
            if (response.IsSuccessStatusCode)
            {
                var responseBody = await response.Content.ReadAsStringAsync();
                return JsonConvert.DeserializeObject<T>(responseBody);
            }

            return null;
        }
    }
   
}