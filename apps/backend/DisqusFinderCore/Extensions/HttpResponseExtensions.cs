using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;

namespace DisqusFinderCore.Extensions
{
    public static class HttpResponseExtensions
    {
        public static async Task StreamSse<T>(this HttpResponse response, IAsyncCursor<T> cursor, Func<T, object> func)
        {
            response.Headers.Add("Content-Type", "text/event-stream");
            while (await cursor.MoveNextAsync())
            {
                var cursorBatch = cursor.Current;
                foreach (var data in cursorBatch)
                {
                    await response.WriteAsync("data:" + JsonConvert.SerializeObject(
                                                  func(data),
                                                  new JsonSerializerSettings
                                                  {
                                                      ContractResolver =
                                                          new CamelCasePropertyNamesContractResolver()
                                                  }) + "\n\n");
                    response.Body.Flush();
                }
            }
        }
    }
}