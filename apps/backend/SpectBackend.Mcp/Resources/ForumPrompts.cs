using System.ComponentModel;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Resources;

/// <summary>
/// The <c>forum</c> prompt (<c>/forum @présház</c> in the SPECT chat): the picked forum as an embedded
/// <c>spect://forums/{forumId}</c> resource, and the ask to offer what can be done with it. The SPECT chat answers
/// it itself with a <c>forumActions</c> block; other MCP clients get the instruction text for their model.
/// </summary>
[McpServerPromptType]
public sealed class ForumPrompts(IMongoDao mongoDao)
{
    public const string ForumPromptName = "forum";

    [McpServerPrompt(Name = ForumPromptName, Title = "Forum"),
     Description("Pick a forum and choose what to do with it: activity graph, last active users, last comments and regorings, newest threads.")]
    public async Task<GetPromptResult> Forum(
        [Description("Disqus forum ID (short name), or a spect://forums/{forumId} resource URI. Completion offers the IDs of forums matching the typed name.")] string forumId,
        CancellationToken cancellationToken = default)
    {
        var resource = await ForumResources.ReadAsync(mongoDao, forumId, cancellationToken);
        return new GetPromptResult
        {
            Description = "The picked forum and what can be done with it.",
            Messages =
            [
                new PromptMessage { Role = Role.User, Content = new EmbeddedResourceBlock { Resource = resource } },
                new PromptMessage
                {
                    Role = Role.User,
                    Content = new TextContentBlock
                    {
                        Text = """
                            I picked this forum. Name it in one short sentence (say when its ingestion is paused), then
                            ask what to do with it, offering: activity graph (1 or 7 days), the last active users, last
                            comments, last regorings, newest threads. Do nothing else until I choose.
                            """
                    }
                }
            ]
        };
    }
}
