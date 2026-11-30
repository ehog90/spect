using System;
using System.Collections.Generic;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    /// <summary>
    /// Response of <c>GET /api/votes/user-votes</c>: the statistics of <see cref="UserVotesCast"/>, with the voted
    /// comments as full <see cref="Comment"/> objects.
    /// </summary>
    public sealed record UserVotesResponse(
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
}
