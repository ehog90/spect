using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;
using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using Newtonsoft.Json.Serialization;
using HttpResponse = Microsoft.AspNetCore.Http.HttpResponse;

namespace SpectBackend.Extensions
{
    public static class HttpResponseExtensions
    {
        private static readonly JsonSerializerSettings SerializerSettings;

        static HttpResponseExtensions()
        {
            SerializerSettings = new JsonSerializerSettings
            {
                ContractResolver = new CamelCasePropertyNamesContractResolver(),
                Converters = new List<JsonConverter> {new StringEnumConverter()}
            };
        }


        public static async Task<int> EventStream<T>(this HttpResponse response, CancellationToken cancellationToken,
            IAsyncCursor<T> cursor,
            Func<T, object> mapper)
        { 
            int count = 0;
            while (await cursor.MoveNextAsync(cancellationToken))
            {
                var cursorBatch = cursor.Current;
                foreach (var data in cursorBatch)
                {
                    ++count;
                    await response.WriteAsync("data: " + JsonConvert.SerializeObject(
                        mapper(data),
                        SerializerSettings) + "\n\n", cancellationToken);
                    await response.Body.FlushAsync(cancellationToken);
                }
            }
            return count;
        }

        public static void AddSseHeaders(this HttpResponse httpResponse)
        {
            httpResponse.Headers.Add("Content-Type", "text/event-stream");
            httpResponse.Headers.Add("Connection", "keep-alive");
        }
    }
}