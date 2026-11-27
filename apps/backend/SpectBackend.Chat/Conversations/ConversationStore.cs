using System.Collections.Concurrent;
using Anthropic.Models.Beta.Messages;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Conversations;

/// <summary>A chat conversation: the message history sent to Claude and the threads the tools returned.</summary>
public sealed class Conversation(string id)
{
    public string Id { get; } = id;

    /// <summary>Held while a turn runs, so two requests cannot interleave messages of the same conversation.</summary>
    public SemaphoreSlim Lock { get; } = new(1, 1);

    public List<BetaMessageParam> Messages { get; } = [];

    /// <summary>Threads seen in tool results, by thread ID (see <see cref="Responses.ThreadExtractor"/>).</summary>
    public Dictionary<string, SavedThread> KnownThreads { get; } = new(StringComparer.Ordinal);

    public DateTimeOffset LastUsed { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>
/// Keeps conversations in memory. They are lost on restart and not shared between instances, which suits a single
/// chat container; conversations idle for longer than <see cref="IdleTimeout"/> are dropped.
/// </summary>
public sealed class ConversationStore
{
    private static readonly TimeSpan IdleTimeout = TimeSpan.FromHours(6);
    private readonly ConcurrentDictionary<string, Conversation> _conversations = new(StringComparer.Ordinal);

    /// <summary>Returns the conversation with <paramref name="id"/>, or a new one when it is null or unknown.</summary>
    public Conversation GetOrCreate(string? id)
    {
        RemoveIdle();
        if (!string.IsNullOrWhiteSpace(id) && _conversations.TryGetValue(id, out var existing))
        {
            existing.LastUsed = DateTimeOffset.UtcNow;
            return existing;
        }

        var conversation = new Conversation(Guid.NewGuid().ToString("N"));
        _conversations[conversation.Id] = conversation;
        return conversation;
    }

    public bool Remove(string id) => _conversations.TryRemove(id, out _);

    private void RemoveIdle()
    {
        var cutoff = DateTimeOffset.UtcNow - IdleTimeout;
        foreach (var (id, conversation) in _conversations)
        {
            if (conversation.LastUsed < cutoff)
            {
                _conversations.TryRemove(id, out _);
            }
        }
    }
}
