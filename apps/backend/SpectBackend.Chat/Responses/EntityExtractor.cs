using System.Text.Json;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Responses;

/// <summary>
/// Collects the threads and pictures found in MCP tool results, so they can be attached to an answer although the
/// Spect API has no route to load one by ID.
/// </summary>
public static class EntityExtractor
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    /// <summary>Adds every thread and picture in <paramref name="toolResult"/> to the known entities.</summary>
    /// <remarks>
    /// Thread objects of the MCP tools (ThreadDto) replace what is already known. Comments (CommentDto) only name
    /// their thread, so they add a thread with ID, title, link and forum when nothing better is known yet.
    /// Pictures (MediaDto) are kept by media name, in the <see cref="BasicMediaInfo"/> shape of the media routes.
    /// </remarks>
    public static void Collect(JsonElement toolResult, KnownEntities known)
    {
        switch (toolResult.ValueKind)
        {
            case JsonValueKind.Array:
                foreach (var item in toolResult.EnumerateArray())
                {
                    Collect(item, known);
                }

                break;
            case JsonValueKind.Object:
                if (TryReadThread(toolResult) is { } thread)
                {
                    known.Threads[thread.ThreadId] = thread;
                }
                else if (TryReadCommentThread(toolResult) is { } commentThread)
                {
                    known.Threads.TryAdd(commentThread.ThreadId, commentThread);
                }
                else if (TryReadMedia(toolResult) is { } media)
                {
                    known.Media[media.Name] = media;
                }

                foreach (var property in toolResult.EnumerateObject())
                {
                    Collect(property.Value, known);
                }

                break;
        }
    }

    private static SavedThread? TryReadThread(JsonElement element)
    {
        if (GetString(element, "threadId") is not { } threadId || !Has(element, "lastPush") ||
            !Has(element, "title"))
        {
            return null;
        }

        var title = GetString(element, "title");
        return new SavedThread
        {
            ThreadId = threadId,
            Title = title,
            CleanTitle = title,
            Link = GetString(element, "link"),
            ForumId = GetString(element, "forumId"),
            Slug = GetString(element, "slug"),
            Created = GetDate(element, "created") ?? default,
            LastPush = GetDate(element, "lastPush") ?? default,
            CommentCount = Get(element, "commentCount") is { ValueKind: JsonValueKind.Number } count
                ? count.GetInt32()
                : 0
        };
    }

    private static SavedThread? TryReadCommentThread(JsonElement element)
    {
        if (GetString(element, "threadId") is not { } threadId || !Has(element, "threadName"))
        {
            return null;
        }

        var title = GetString(element, "threadName");
        return new SavedThread
        {
            ThreadId = threadId,
            Title = title,
            CleanTitle = title,
            Link = GetString(element, "threadLink"),
            ForumId = GetString(element, "forumId")
        };
    }

    private static BasicMediaInfo? TryReadMedia(JsonElement element)
    {
        if (GetString(element, "name") is not { Length: > 0 } || !Has(element, "lastTime") ||
            !Has(element, "isAnimated") || !Has(element, "commentsCount"))
        {
            return null;
        }

        try
        {
            return element.Deserialize<BasicMediaInfo>(JsonOptions);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static JsonElement? Get(JsonElement element, string name)
    {
        foreach (var property in element.EnumerateObject())
        {
            if (string.Equals(property.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                return property.Value;
            }
        }

        return null;
    }

    private static bool Has(JsonElement element, string name) => Get(element, name) is not null;

    private static string? GetString(JsonElement element, string name) =>
        Get(element, name) is { ValueKind: JsonValueKind.String } value ? value.GetString() : null;

    private static DateTime? GetDate(JsonElement element, string name) =>
        Get(element, name) is { ValueKind: JsonValueKind.String } value && value.TryGetDateTime(out var date)
            ? date
            : null;
}

/// <summary>Threads and pictures seen in the tool results of one conversation.</summary>
public sealed class KnownEntities
{
    /// <summary>Threads by thread ID.</summary>
    public Dictionary<string, SavedThread> Threads { get; } = new(StringComparer.Ordinal);

    /// <summary>Pictures by media name.</summary>
    public Dictionary<string, BasicMediaInfo> Media { get; } = new(StringComparer.Ordinal);
}
