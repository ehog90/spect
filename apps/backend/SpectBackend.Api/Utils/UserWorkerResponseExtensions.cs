using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;

namespace SpectBackend.Utils;

public static class UserWorkerResponseExtensions
{
    /// <summary>Returns the user worker's status code and JSON body unchanged.</summary>
    public static async Task<IActionResult> ToActionResultAsync(this HttpResponseMessage response,
        CancellationToken cancellationToken)
    {
        var content = await response.Content.ReadAsStringAsync(cancellationToken);
        return new ContentResult
        {
            StatusCode = (int)response.StatusCode,
            Content = content,
            ContentType = "application/json"
        };
    }
}
