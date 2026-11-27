using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("A name a Disqus user has been known by.")]
public sealed record LastKnownName(
    [property: Description("Display name shown on Disqus. For the custom name entry this is the custom name itself, which takes priority over the Disqus names.")]
    string? DisplayName,
    [property: Description("Disqus username (handle). Null for the custom name entry or when unknown.")]
    string? UserName);
