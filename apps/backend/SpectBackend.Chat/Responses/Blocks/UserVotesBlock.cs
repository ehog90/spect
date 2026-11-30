using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// What a user upvoted and/or downvoted in a window: the statistics of the MCP tool <c>get_user_votes</c> and the
/// voted comments, loaded from the Spect API (<c>GET /api/comments/{id}</c>) so the client can show them with its
/// comment component. Added whenever Claude calls <c>get_user_votes</c>; one block per user and vote filter.
/// </summary>
/// <param name="UserId">Disqus user ID of the voter.</param>
/// <param name="From">Window start (inclusive), applied to the post time of the comments.</param>
/// <param name="To">Window end (exclusive).</param>
/// <param name="Vote"><c>all</c>, <c>up</c> or <c>down</c>: which votes were counted.</param>
/// <param name="Comments">The voted comments, newest first; comments the API no longer has are left out.</param>
/// <param name="CommentsTruncated">More comments were voted on than listed; the statistics count all of them.</param>
public sealed record UserVotesBlock(
    string UserId,
    DateTimeOffset From,
    DateTimeOffset To,
    string Vote,
    int Upvotes,
    int Downvotes,
    int AuthorCount,
    IReadOnlyList<VotedAuthor> Authors,
    IReadOnlyList<VotedForum> Forums,
    IReadOnlyList<VotedThread> Threads,
    int BucketHours,
    IReadOnlyList<VoteBucket> Timeline,
    IReadOnlyList<UserVoteComment> Comments,
    bool CommentsTruncated);

/// <param name="Vote"><c>up</c> or <c>down</c>.</param>
/// <param name="Comment">The comment, as <c>GET /api/comments/{id}</c> returns it.</param>
public sealed record UserVoteComment(string Vote, Comment Comment);
