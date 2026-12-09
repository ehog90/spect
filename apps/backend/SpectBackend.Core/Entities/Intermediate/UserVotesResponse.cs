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

    /// <summary>
    /// Response of <c>GET /api/votes/user-votes-received</c>: the statistics of <see cref="UserVotesReceived"/>, with
    /// the voted comments as full <see cref="Comment"/> objects.
    /// </summary>
    public sealed record UserVotesReceivedResponse(
        string UserId,
        DateTimeOffset From,
        DateTimeOffset To,
        string Vote,
        int Upvotes,
        int Downvotes,
        int CommentCount,
        int VoterCount,
        IReadOnlyList<Voter> Voters,
        IReadOnlyList<VotedForum> Forums,
        IReadOnlyList<VotedThread> Threads,
        int BucketHours,
        IReadOnlyList<VoteBucket> Timeline,
        IReadOnlyList<ReceivedVoteCommentView> Comments,
        bool CommentsTruncated);

    /// <param name="Upvotes">Upvotes the comment received (0 when the filter is <c>down</c>).</param>
    /// <param name="Downvotes">Downvotes the comment received (0 when the filter is <c>up</c>).</param>
    /// <param name="Comment">The comment, as <c>GET /api/comments/{id}</c> returns it.</param>
    public sealed record ReceivedVoteCommentView(int Upvotes, int Downvotes, Comment Comment);
}
