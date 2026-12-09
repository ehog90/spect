using System.Text.Json;
using Anthropic.Models.Beta.Messages;
using MongoDB.Bson.Serialization.Attributes;
using MongoDB.Driver;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Conversations;

/// <summary>A stored conversation without its turns: what the conversation list shows.</summary>
[BsonIgnoreExtraElements]
public sealed class ConversationDocument
{
    [BsonId] public string Id { get; set; } = "";

    /// <summary>Short summary of the first prompt (see <see cref="ConversationSummarizer"/>).</summary>
    [BsonElement("summary")] public string? Summary { get; set; }

    /// <summary>The summary comes from a slash command's turn; the next ordinary turn writes it again.</summary>
    [BsonElement("summaryFromCommand")] public bool SummaryFromCommand { get; set; }

    [BsonElement("createdAt")] public DateTime CreatedAt { get; set; }

    [BsonElement("lastUsedAt")] public DateTime LastUsedAt { get; set; }

    [BsonElement("turnCount")] public int TurnCount { get; set; }

    [BsonElement("model")] public string? Model { get; set; }

    /// <summary>Threads seen in tool results, so a reloaded conversation can still show them.</summary>
    [BsonElement("knownThreads")] public List<SavedThread> KnownThreads { get; set; } = [];
}

/// <summary>One question and its answer, with the messages it added to the Claude history.</summary>
[BsonIgnoreExtraElements]
public sealed class ConversationTurnDocument
{
    [BsonId] public string Id { get; set; } = "";

    [BsonElement("conversationId")] public string ConversationId { get; set; } = "";

    /// <summary>0 for the first turn.</summary>
    [BsonElement("index")] public int Index { get; set; }

    [BsonElement("createdAt")] public DateTime CreatedAt { get; set; }

    [BsonElement("message")] public string Message { get; set; } = "";

    /// <summary>The <see cref="Responses.ChatResponse"/> as the client got it (JSON).</summary>
    [BsonElement("response")] public string ResponseJson { get; set; } = "";

    /// <summary>
    /// The Claude messages of this turn, serialised by the SDK. Kept as a JSON string rather than BSON so they come
    /// back byte-identical: thinking signatures and the prompt cache depend on it.
    /// </summary>
    [BsonElement("messages")] public string MessagesJson { get; set; } = "[]";
}

/// <summary>
/// Stores conversations in MongoDB (same <c>MONGO_HOST</c> / <c>MONGO_PORT</c> as the other services), in the
/// <c>chat-conversations</c> and <c>chat-conversation-turns</c> collections. Turns are stored one document each, so
/// saving a turn is an insert and no document grows with the conversation.
/// </summary>
public sealed class ConversationRepository
{
    private const string DatabaseName = "disqus-finder-dotnet";
    private readonly IMongoCollection<ConversationDocument> _conversations;
    private readonly IMongoCollection<ConversationTurnDocument> _turns;
    private Task? _indexes;

    public ConversationRepository(IConfiguration configuration)
    {
        var host = configuration["MONGO_HOST"] is { Length: > 0 } configuredHost ? configuredHost : "localhost";
        var port = int.TryParse(configuration["MONGO_PORT"], out var configuredPort) && configuredPort is > 0 and <= 65535
            ? configuredPort
            : 27017;
        var client = new MongoClient(new MongoClientSettings
        {
            Server = new MongoServerAddress(host, port),
            ConnectTimeout = TimeSpan.FromSeconds(15),
            WaitQueueTimeout = TimeSpan.FromSeconds(10),
            ApplicationName = "spect-chat",
            // Chat traffic is light; keep the pool small (each connection costs mongod ~1 MB).
            MaxConnectionPoolSize = 5,
            MaxConnectionIdleTime = TimeSpan.FromSeconds(60)
        });
        var database = client.GetDatabase(DatabaseName);
        _conversations = database.GetCollection<ConversationDocument>("chat-conversations");
        _turns = database.GetCollection<ConversationTurnDocument>("chat-conversation-turns");
    }

    /// <summary>Conversations used most recently first. <paramref name="before"/> pages by last use.</summary>
    public async Task<List<ConversationDocument>> ListAsync(int limit, DateTime? before,
        CancellationToken cancellationToken)
    {
        await EnsureIndexesAsync();
        var filter = before is { } cutoff
            ? Builders<ConversationDocument>.Filter.Lt(c => c.LastUsedAt, cutoff)
            : Builders<ConversationDocument>.Filter.Empty;
        return await _conversations.Find(filter)
            .Project<ConversationDocument>(Builders<ConversationDocument>.Projection.Exclude(c => c.KnownThreads))
            .SortByDescending(c => c.LastUsedAt)
            .Limit(limit)
            .ToListAsync(cancellationToken);
    }

    public async Task<ConversationDocument?> GetAsync(string id, CancellationToken cancellationToken)
    {
        await EnsureIndexesAsync();
        return await _conversations.Find(c => c.Id == id).FirstOrDefaultAsync(cancellationToken);
    }

    /// <summary>The turns of a conversation in order.</summary>
    public async Task<List<ConversationTurnDocument>> GetTurnsAsync(string conversationId,
        CancellationToken cancellationToken)
    {
        await EnsureIndexesAsync();
        return await _turns.Find(t => t.ConversationId == conversationId)
            .SortBy(t => t.Index)
            .ToListAsync(cancellationToken);
    }

    /// <summary>Adds a turn and updates the conversation (created on its first turn).</summary>
    public async Task SaveTurnAsync(Conversation conversation, ConversationTurnDocument turn,
        IReadOnlyList<SavedThread> knownThreads, string model, CancellationToken cancellationToken)
    {
        await EnsureIndexesAsync();
        // Replace, not insert: a retried save of the same turn must not fail on the unique index.
        await _turns.ReplaceOneAsync(t => t.Id == turn.Id, turn, new ReplaceOptions { IsUpsert = true },
            cancellationToken);
        // An edited turn replaces the one at its index: the turns after it belong to the old history.
        await _turns.DeleteManyAsync(t => t.ConversationId == conversation.Id && t.Index > turn.Index,
            cancellationToken);
        var update = Builders<ConversationDocument>.Update
            .SetOnInsert(c => c.CreatedAt, conversation.CreatedAt.UtcDateTime)
            .Set(c => c.LastUsedAt, turn.CreatedAt)
            .Set(c => c.TurnCount, turn.Index + 1)
            .Set(c => c.Summary, conversation.Summary)
            .Set(c => c.SummaryFromCommand, conversation.SummaryFromCommand)
            .Set(c => c.Model, model)
            .Set(c => c.KnownThreads, knownThreads.ToList());
        await _conversations.UpdateOneAsync(c => c.Id == conversation.Id, update,
            new UpdateOptions { IsUpsert = true }, cancellationToken);
    }

    /// <summary>Deletes the conversation and its turns. False when there was no such conversation.</summary>
    public async Task<bool> DeleteAsync(string id, CancellationToken cancellationToken)
    {
        await EnsureIndexesAsync();
        var turns = await _turns.DeleteManyAsync(t => t.ConversationId == id, cancellationToken);
        var conversation = await _conversations.DeleteOneAsync(c => c.Id == id, cancellationToken);
        return conversation.DeletedCount > 0 || turns.DeletedCount > 0;
    }

    public static string SerializeMessages(IEnumerable<BetaMessageParam> messages) =>
        JsonSerializer.Serialize(messages.ToList());

    public static List<BetaMessageParam> DeserializeMessages(string json) =>
        JsonSerializer.Deserialize<List<BetaMessageParam>>(json) ?? [];

    /// <summary>Creates the indexes once; tried again on the next call when it failed (for example Mongo was down).</summary>
    private Task EnsureIndexesAsync()
    {
        var indexes = _indexes;
        if (indexes is null || indexes.IsFaulted || indexes.IsCanceled)
        {
            // Creating an existing index is a no-op, so a race that runs this twice is harmless.
            _indexes = indexes = CreateIndexesAsync();
        }

        return indexes;
    }

    private async Task CreateIndexesAsync()
    {
        await _turns.Indexes.CreateOneAsync(new CreateIndexModel<ConversationTurnDocument>(
            Builders<ConversationTurnDocument>.IndexKeys.Ascending(t => t.ConversationId).Ascending(t => t.Index),
            new CreateIndexOptions { Unique = true }));
        await _conversations.Indexes.CreateOneAsync(new CreateIndexModel<ConversationDocument>(
            Builders<ConversationDocument>.IndexKeys.Descending(c => c.LastUsedAt)));
    }
}
