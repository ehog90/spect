using System.Text;

namespace SpectBackend.Mcp.Tools;

internal static class SearchCursor
{
    // Same format as the API's chronology cursor: base64url of "<UTC ticks>|<comment ID>".
    public static string Encode(DateTime time, string disqusId)
    {
        var utc = DateTime.SpecifyKind(time, DateTimeKind.Utc);
        var raw = $"{utc.Ticks}|{disqusId}";
        return Convert.ToBase64String(Encoding.UTF8.GetBytes(raw)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }
}
