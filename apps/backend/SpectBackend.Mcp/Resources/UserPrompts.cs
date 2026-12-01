using System.ComponentModel;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Resources;

/// <summary>
/// The <c>user</c> prompt (<c>/user @name</c> in the SPECT chat): the picked user as an embedded
/// <c>spect://users/{userId}</c> resource, and the ask to offer what can be done with them. The SPECT chat answers
/// it itself with a <c>userActions</c> block; other MCP clients get the instruction text for their model.
/// </summary>
[McpServerPromptType]
public sealed class UserPrompts(UserWorkerApiClient userWorker)
{
    public const string UserPromptName = "user";

    [McpServerPrompt(Name = UserPromptName, Title = "User"),
     Description("Pick a user and choose what to do with them: cadre sheet, pictures, heatmap, word clouds, last comments and regorings, votes, Disqus block.")]
    public async Task<GetPromptResult> User(
        [Description("Disqus user ID, or a spect://users/{userId} resource URI. Completion offers the IDs of users matching the typed name.")] string userId,
        CancellationToken cancellationToken = default)
    {
        var resource = await UserResources.ReadAsync(userWorker, userId, cancellationToken);
        return new GetPromptResult
        {
            Description = "The picked user and what can be done with them.",
            Messages =
            [
                new PromptMessage { Role = Role.User, Content = new EmbeddedResourceBlock { Resource = resource } },
                new PromptMessage
                {
                    Role = Role.User,
                    Content = new TextContentBlock
                    {
                        Text = """
                            I picked this user. Name them in one short sentence, then ask what to do with them, offering:
                            cadre sheet, pictures, heatmap, word cloud (1 or 7 days), sliding word cloud, last comments,
                            last regorings, the votes they cast, the votes they received, their vote balance (last 24 hours),
                            Disqus block, and lifting the Disqus block when they are blocked. Do nothing else until I choose.
                            """
                    }
                }
            ]
        };
    }
}
