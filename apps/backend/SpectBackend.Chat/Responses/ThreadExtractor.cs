using System.Text.Json;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Responses;

/// <summary>
/// Collects the threads found in MCP tool results as <see cref="SavedThread"/>s, so threads can be attached to an
/// answer although the Spect API has no route to load one by ID.
/// </summary>
public static class ThreadExtractor
{
    /// <summary>Adds every thread in <paramref name="toolResult"/> to <paramref name="threads"/>.</summary>
    /// <remarks>
    /// Thread objects of the MCP tools (ThreadDto) replace what is already known. Comments (CommentDto) only name
    /// their thread, so they add a thread with ID, title, link and forum when nothing better is known yet.
    /// </remarks>
    public static void Collect(JsonElement toolResult, IDictionary<string, SavedThread> threads)
    {
        switch (toolResult.ValueKind)
        {
            case JsonValueKind.Array:
                foreach (var item in toolResult.EnumerateArray())
                {
                    Collect(item, threads);
                }

                break;
            case JsonValueKind.Object:
                if (TryReadThread(toolResult) is { } thread)
                {
                    threads[thread.ThreadId] = thread;
                }
                else if (TryReadCommentThread(toolResult) is { } commentThread)
                {
                    threads.TryAdd(commentThread.ThreadId, commentThread);
                }

                foreach (var property in toolResult.EnumerateObject())
                {
                    Collect(property.Value, threads);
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
