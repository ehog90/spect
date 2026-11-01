using System.Collections.Generic;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using MongoDB.Driver;

namespace SpectBackend.Utils
{
    public static class SseHelper
    {
        private static readonly JsonSerializerOptions SerializerOptions = new(JsonSerializerDefaults.Web);

        public static async Task InitAsync(HttpResponse response, CancellationToken cancellationToken)
        {
            response.Headers["Content-Type"] = "text/event-stream";
            response.Headers["Cache-Control"] = "no-cache";
            response.Headers["X-Accel-Buffering"] = "no";
            response.HttpContext.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();
            await response.StartAsync(cancellationToken);
        }

        public static async Task WriteItemsAsync<T>(HttpResponse response, IEnumerable<T> items, CancellationToken cancellationToken)
        {
            foreach (var item in items)
            {
                if (cancellationToken.IsCancellationRequested) break;
                var json = JsonSerializer.Serialize(item, SerializerOptions);
                await response.WriteAsync($"data: {json}\n\n", cancellationToken);
                await response.Body.FlushAsync(cancellationToken);
            }

            await WriteDoneAsync(response, cancellationToken);
        }

        public static async Task WriteItemsAsync<T>(HttpResponse response, IAsyncEnumerable<T> items, CancellationToken cancellationToken)
        {
            await foreach (var item in items.WithCancellation(cancellationToken))
            {
                var json = JsonSerializer.Serialize(item, SerializerOptions);
                await response.WriteAsync($"data: {json}\n\n", cancellationToken);
                await response.Body.FlushAsync(cancellationToken);
            }

            await WriteDoneAsync(response, cancellationToken);
        }

        public static async Task WriteItemsAsync<T>(HttpResponse response, IAsyncCursor<T> cursor, CancellationToken cancellationToken)
        {
            while (await cursor.MoveNextAsync(cancellationToken))
            {
                foreach (var item in cursor.Current)
                {
                    var json = JsonSerializer.Serialize(item, SerializerOptions);
                    await response.WriteAsync($"data: {json}\n\n", cancellationToken);
                    await response.Body.FlushAsync(cancellationToken);
                }
            }

            await WriteDoneAsync(response, cancellationToken);
        }

        private static async Task WriteDoneAsync(HttpResponse response, CancellationToken cancellationToken)
        {
            await response.WriteAsync("event: done\ndata: {}\n\n", cancellationToken);
            await response.Body.FlushAsync(cancellationToken);
        }
    }
}
