using System.Collections.Concurrent;
using Anthropic.Models.Beta.Messages;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Conversations;

public sealed record TruncationSnapshot(List<BetaMessageParam> Messages, List<int> TurnMessageCounts, int TurnCount,
    string? Summary, bool SummaryFromCommand);

/// <summary>A chat conversation: the message history sent to Claude and the threads the tools returned.</summary>
public sealed class Conversation(string id, DateTimeOffset createdAt)
{
    public string Id { get; } = id;

    public DateTimeOffset CreatedAt { get; } = createdAt;

    /// <summary>Held while a turn runs, so two requests cannot interleave messages of the same conversation.</summary>
    public SemaphoreSlim Lock { get; } = new(1, 1);

    public List<BetaMessageParam> Messages { get; } = [];

    /// <summary>How many of <see cref="Messages"/> each finished turn added, by turn index.</summary>
    public List<int> TurnMessageCounts { get; } = [];

    /// <summary>Threads seen in tool results (see <see cref="Responses.EntityExtractor"/>).</summary>
    public Responses.KnownEntities Known { get; } = new();

    /// <summary>Short summary of the first prompt; null until the first turn has finished.</summary>
    public string? Summary { get; set; }

    /// <summary>The summary was written from a slash command's turn, so the next ordinary turn writes it again.</summary>
    public bool SummaryFromCommand { get; set; }

    /// <summary>Finished turns; also the index of the next one.</summary>
    public int TurnCount { get; set; }

    /// <summary>
    /// Drops the turn with <paramref name="index"/> and every later one from memory, so the history ends before it.
    /// Returns what is needed to undo it.
    /// </summary>
    public TruncationSnapshot TruncateTo(int index)
    {
        var snapshot = new TruncationSnapshot([.. Messages], [.. TurnMessageCounts], TurnCount, Summary, SummaryFromCommand);
        var dropped = TurnMessageCounts.Skip(index).Sum();
        Messages.RemoveRange(Messages.Count - dropped, dropped);
        TurnMessageCounts.RemoveRange(index, TurnMessageCounts.Count - index);
        TurnCount = index;
        if (index == 0)
        {
            // The summary is the first prompt's: write it again for the edited one.
            Summary = null;
        }

        return snapshot;
    }

    /// <summary>Puts back what <see cref="TruncateTo"/> removed, when the edited turn failed.</summary>
    public void Restore(TruncationSnapshot snapshot)
    {
        Messages.Clear();
        Messages.AddRange(snapshot.Messages);
        TurnMessageCounts.Clear();
        TurnMessageCounts.AddRange(snapshot.TurnMessageCounts);
        TurnCount = snapshot.TurnCount;
        Summary = snapshot.Summary;
        SummaryFromCommand = snapshot.SummaryFromCommand;
    }

    public DateTimeOffset LastUsed { get; set; } = DateTimeOffset.UtcNow;

    /// <summary>Set when the conversation is deleted, so a turn still running does not store it again.</summary>
    public bool Deleted { get; set; }
}

/// <summary>
/// Conversations: stored in MongoDB through <see cref="ConversationRepository"/>, with the ones in use cached in
/// memory. Conversations idle for longer than <see cref="IdleTimeout"/> leave the cache and are loaded again when
/// used.
/// </summary>
public sealed class ConversationStore(ConversationRepository repository, ILogger<ConversationStore> logger)
{
    private static readonly TimeSpan IdleTimeout = TimeSpan.FromHours(1);
    private readonly ConcurrentDictionary<string, Conversation> _conversations = new(StringComparer.Ordinal);

    /// <summary>
    /// Returns the conversation with <paramref name="id"/> from the cache or the database, or a new one when it is
    /// null or unknown.
    /// </summary>
    public async Task<Conversation> GetOrCreateAsync(string? id, CancellationToken cancellationToken)
    {
        RemoveIdle();
        if (!string.IsNullOrWhiteSpace(id))
        {
            if (_conversations.TryGetValue(id, out var cached))
            {
                cached.LastUsed = DateTimeOffset.UtcNow;
                return cached;
            }

            if (await LoadAsync(id, cancellationToken) is { } loaded)
            {
                // Two requests may load the same conversation at once; both must use the same instance (and lock).
                return _conversations.GetOrAdd(id, loaded);
            }
        }

        var conversation = new Conversation(Guid.NewGuid().ToString("N"), DateTimeOffset.UtcNow);
        _conversations[conversation.Id] = conversation;
        return conversation;
    }

    /// <summary>
    /// Stores a finished turn. A failed save is logged, not thrown: the user already has the answer, and the
    /// conversation goes on from memory.
    /// </summary>
    public async Task SaveTurnAsync(Conversation conversation, ConversationTurnDocument turn, string model,
        CancellationToken cancellationToken)
    {
        if (conversation.Deleted)
        {
            return;
        }

        List<SavedThread> knownThreads;
        lock (conversation.Known)
        {
            knownThreads = conversation.Known.Threads.Values.ToList();
        }

        try
        {
            await repository.SaveTurnAsync(conversation, turn, knownThreads, model, cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            logger.LogError(exception, "Could not store turn {Turn} of conversation {Conversation}", turn.Index,
                conversation.Id);
        }
    }

    /// <summary>Deletes the conversation from the cache and the database. False when it did not exist.</summary>
    public async Task<bool> RemoveAsync(string id, CancellationToken cancellationToken)
    {
        var cached = _conversations.TryRemove(id, out var conversation);
        if (conversation is not null)
        {
            conversation.Deleted = true;
        }

        var stored = await repository.DeleteAsync(id, cancellationToken);
        return cached || stored;
    }

    private async Task<Conversation?> LoadAsync(string id, CancellationToken cancellationToken)
    {
        var document = await repository.GetAsync(id, cancellationToken);
        if (document is null)
        {
            return null;
        }

        var turns = await repository.GetTurnsAsync(id, cancellationToken);
        var conversation = new Conversation(document.Id, new DateTimeOffset(document.CreatedAt, TimeSpan.Zero))
        {
            Summary = document.Summary,
            SummaryFromCommand = document.SummaryFromCommand,
            TurnCount = turns.Count == 0 ? 0 : turns[^1].Index + 1,
            LastUsed = DateTimeOffset.UtcNow
        };
        foreach (var turn in turns)
        {
            var messages = ConversationRepository.DeserializeMessages(turn.MessagesJson);
            conversation.Messages.AddRange(messages);
            conversation.TurnMessageCounts.Add(messages.Count);
        }

        foreach (var thread in document.KnownThreads)
        {
            conversation.Known.Threads[thread.ThreadId] = thread;
        }

        return conversation;
    }

    private void RemoveIdle()
    {
        var cutoff = DateTimeOffset.UtcNow - IdleTimeout;
        foreach (var (id, conversation) in _conversations)
        {
            // A conversation whose turn is running is in use, however long ago it started.
            if (conversation.LastUsed < cutoff && conversation.Lock.CurrentCount > 0)
            {
                _conversations.TryRemove(id, out _);
            }
        }
    }
}
