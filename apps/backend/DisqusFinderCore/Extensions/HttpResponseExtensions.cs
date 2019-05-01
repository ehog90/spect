using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;
using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using Newtonsoft.Json.Serialization;

namespace DisqusFinderCore.Extensions
{
    public static class HttpResponseExtensions
    {
        private static readonly JsonSerializerSettings _serializerSettings;

        static HttpResponseExtensions()
        {
            _serializerSettings = new JsonSerializerSettings
            {
                ContractResolver = new CamelCasePropertyNamesContractResolver(),
                Converters = new List<JsonConverter> {new StringEnumConverter()}
            };
        }


        public static async Task StreamSse<T>(this HttpResponse response, IAsyncCursor<T> cursor, Func<T, object> func)
        {
            response.Headers.Add("Content-Type", "text/event-stream");
            var settings = new JsonSerializerSettings();
            settings.ContractResolver = new CamelCasePropertyNamesContractResolver();
            settings.Converters = new List<JsonConverter> {new StringEnumConverter()};

            while (await cursor.MoveNextAsync())
            {
                var cursorBatch = cursor.Current;
                foreach (var data in cursorBatch)
                {
                    await response.WriteAsync("data:" + JsonConvert.SerializeObject(
                                                  func(data),
                                                  _serializerSettings) + "\n\n");
                    response.Body.Flush();
                }
            }
        }
    }
}