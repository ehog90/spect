using System.ComponentModel;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Mcp.Tools;

[Description("One page of a thread's comments, newest first, with replies nested under their parent.")]
public sealed record ThreadCommentsPage(
    [property: Description("The thread the comments belong to.")]
    ThreadDto? Thread,
    [property: Description("Comments of this page: top-level comments newest first, each followed directly by its replies (newest first at every level). Use Depth and ParentDisqusId to rebuild the tree.")]
    IReadOnlyList<ThreadCommentDto> Comments,
    [property: Description("Everyone who commented in the thread with their comment counts, most active first. Only present on the first page (no cursor), null on later pages.")]
    IReadOnlyList<ThreadParticipant>? Participants,
    [property: Description("Pass as cursor to get the next page. Null when there are no more top-level comments.")]
    string? NextCursor)
{
    public static ThreadCommentsPage From(CommentChronologyView view)
    {
        var comments = new List<ThreadCommentDto>();
        foreach (var node in view.Chronology)
        {
            Flatten(node, null, 0, comments);
        }

        var participants = view.ParticipatedUsers?
            .OrderByDescending(pair => pair.Value)
            .ThenBy(pair => pair.Key, StringComparer.Ordinal)
            .Select(pair => new ThreadParticipant(pair.Key, pair.Value))
            .ToList();
        return new ThreadCommentsPage(view.Thread is null ? null : ThreadDto.From(view.Thread), comments,
            participants, view.NextCursor);
    }

    private static void Flatten(CommentChronology node, string? parentId, int depth, List<ThreadCommentDto> output)
    {
        var body = node.Comment?.CommentBody;
        output.Add(new ThreadCommentDto(body?.DisqusId, parentId, depth, body?.Time ?? default,
            body?.Author?.UserId, body?.Author?.DisplayName, body?.Author?.UserName, body?.Message?.Raw,
            node.Comment?.Images?.Count() ?? 0));
        foreach (var child in node.Children)
        {
            Flatten(child, body?.DisqusId, depth + 1, output);
        }
    }
}
