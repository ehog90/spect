using System;
using System.Collections.Generic;
using System.ComponentModel;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Intermediate
{
    /// <summary>
    /// One comment of a user that received votes, as the minimal projection the received-vote statistics need: the
    /// voter IDs of each direction, never the text or images. <see cref="Upvoters"/> / <see cref="Downvoters"/> are
    /// empty when the vote filter excludes that direction.
    /// </summary>
    [BsonIgnoreExtraElements]
    public sealed class ReceivedVoteComment
    {
        [BsonElement("id")] public string CommentId { get; set; }

        /// <summary>When the comment was posted (votes carry no time of their own).</summary>
        [BsonElement("t")] public DateTime Time { get; set; }

        [BsonElement("f")] public string ForumId { get; set; }

        [BsonElement("th")] public string ThreadId { get; set; }

        [BsonElement("tn")] public string ThreadName { get; set; }

        [BsonElement("tl")] public string ThreadLink { get; set; }

        [BsonElement("up")] public List<string> Upvoters { get; set; } = new();

        [BsonElement("down")] public List<string> Downvoters { get; set; } = new();
    }

    [Description("The upvotes and downvotes a user's comments posted in a time window received, with statistics and the voted comments.")]
    public sealed record UserVotesReceived(
        [property: Description("Disqus user ID of the author whose comments received the votes.")]
        string UserId,
        [property: Description("Window start (inclusive), ISO 8601. The window is applied to the post time of the user's comments.")]
        DateTimeOffset From,
        [property: Description("Window end (exclusive), ISO 8601.")]
        DateTimeOffset To,
        [property: Description("Which votes were counted: all, up or down.")]
        string Vote,
        [property: Description("Upvotes the user's comments received.")]
        int Upvotes,
        [property: Description("Downvotes the user's comments received.")]
        int Downvotes,
        [property: Description("Number of the user's comments that received at least one counted vote.")]
        int CommentCount,
        [property: Description("Number of different users who voted on the user's comments.")]
        int VoterCount,
        [property: Description("The users who voted on the user's comments most (upvotes + downvotes), at most 20. Use get_user_details for a voter's name; the custom name takes priority over the Disqus display name.")]
        IReadOnlyList<Voter> Voters,
        [property: Description("Received votes per forum, most votes first.")]
        IReadOnlyList<VotedForum> Forums,
        [property: Description("The threads in which the user's comments received the most votes, at most 10.")]
        IReadOnlyList<VotedThread> Threads,
        [property: Description("Hours per timeline bucket: 1 for windows up to 48 hours, otherwise 24.")]
        int BucketHours,
        [property: Description("Received votes per bucket of comment post time, oldest first, without gaps.")]
        IReadOnlyList<VoteBucket> Timeline,
        [property: Description("The user's voted comments, newest first, at most the requested limit (only IDs and counts, no text).")]
        IReadOnlyList<ReceivedVotedComment> Comments,
        [property: Description("True when more comments received votes than the limit; the statistics still count all of them.")]
        bool CommentsTruncated);

    [Description("A user who voted on the comments.")]
    public sealed record Voter(
        [property: Description("Disqus user ID of the voter.")] string VoterUserId,
        [property: Description("Upvotes this voter gave.")] int Upvotes,
        [property: Description("Downvotes this voter gave.")] int Downvotes);

    [Description("A comment of the user that received votes.")]
    public sealed record ReceivedVotedComment(
        [property: Description("Disqus comment ID.")] string CommentId,
        [property: Description("When the comment was posted, ISO 8601.")] DateTime Time,
        [property: Description("Disqus forum ID.")] string ForumId,
        [property: Description("Disqus thread ID.")] string ThreadId,
        [property: Description("Upvotes the comment received (0 when only downvotes are counted).")] int Upvotes,
        [property: Description("Downvotes the comment received (0 when only upvotes are counted).")] int Downvotes);

    [Description("The votes a user gave and received in a time window, side by side, with the users on the other end.")]
    public sealed record UserVoteBalance(
        [property: Description("Disqus user ID.")]
        string UserId,
        [property: Description("Window start (inclusive), ISO 8601. Applied to the post time of the comments voted on: the comments the user voted on (given) and the user's own comments (received).")]
        DateTimeOffset From,
        [property: Description("Window end (exclusive), ISO 8601.")]
        DateTimeOffset To,
        [property: Description("Which votes were counted: all, up or down.")]
        string Vote,
        [property: Description("Votes the user gave.")]
        VoteTotals Given,
        [property: Description("Votes the user's comments received.")]
        VoteTotals Received,
        [property: Description("Number of different users the user exchanged votes with (in either direction).")]
        int PartnerCount,
        [property: Description("The users the user exchanged the most votes with (given + received), at most 20. Use get_user_details for a name.")]
        IReadOnlyList<VotePartner> Partners,
        [property: Description("Hours per timeline bucket: 1 for windows up to 48 hours, otherwise 24.")]
        int BucketHours,
        [property: Description("Given and received votes per bucket of comment post time, oldest first, without gaps.")]
        IReadOnlyList<VoteBalanceBucket> Timeline);

    [Description("Vote totals of one direction.")]
    public sealed record VoteTotals(
        [property: Description("Upvotes.")] int Upvotes,
        [property: Description("Downvotes.")] int Downvotes,
        [property: Description("Different users on the other end: the authors voted on (given) or the voters (received).")] int UserCount);

    [Description("A user the user exchanged votes with.")]
    public sealed record VotePartner(
        [property: Description("Disqus user ID of the other user.")] string UserId,
        [property: Description("Upvotes the user gave to this user's comments.")] int GivenUpvotes,
        [property: Description("Downvotes the user gave to this user's comments.")] int GivenDownvotes,
        [property: Description("Upvotes this user gave to the user's comments.")] int ReceivedUpvotes,
        [property: Description("Downvotes this user gave to the user's comments.")] int ReceivedDownvotes);

    [Description("Given and received votes on the comments posted in one time bucket.")]
    public sealed record VoteBalanceBucket(
        [property: Description("Bucket start, ISO 8601 (UTC).")] DateTimeOffset Start,
        [property: Description("Upvotes given.")] int GivenUpvotes,
        [property: Description("Downvotes given.")] int GivenDownvotes,
        [property: Description("Upvotes received.")] int ReceivedUpvotes,
        [property: Description("Downvotes received.")] int ReceivedDownvotes);
}
