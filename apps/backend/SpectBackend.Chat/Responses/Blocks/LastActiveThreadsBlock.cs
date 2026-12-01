namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// The answer to the <c>/last_active_threads</c> command: asks the client to load and show the threads of the last
/// hours with <c>GET /api/threads?hours={Hours}&amp;limit={Count}&amp;search={Search}</c>. The chat loads nothing,
/// and Claude is not called.
/// </summary>
/// <param name="Hours">Look back this many hours from the time of loading (1-168, 24 by default).</param>
/// <param name="Count">How many threads to show (1-100, 10 by default).</param>
/// <param name="Search">Text to match against the thread title or slug; null for no filter.</param>
public sealed record LastActiveThreadsBlock(int Hours, int Count, string? Search);
