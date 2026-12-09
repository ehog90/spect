using System;
using System.Collections.Generic;
using System.ComponentModel;

namespace SpectBackend.Entities.Intermediate
{
    [Description("The upvotes and downvotes a user cast on comments posted in a time window, with statistics and the voted comments.")]
    public sealed record UserVotesCast(
        [property: Description("Disqus user ID of the voter.")]
        string UserId,
        [property: Description("Window start (inclusive), ISO 8601. The window is applied to the post time of the comments.")]
        DateTimeOffset From,
        [property: Description("Window end (exclusive), ISO 8601.")]
        DateTimeOffset To,
        [property: Description("Which votes were counted: all, up or down.")]
        string Vote,
        [property: Description("Number of comments the user upvoted.")]
        int Upvotes,
        [property: Description("Number of comments the user downvoted.")]
        int Downvotes,
        [property: Description("Number of different authors the user voted on.")]
        int AuthorCount,
        [property: Description("The authors the user voted on most (upvotes + downvotes), at most 20. Use get_user_details for an author's name; the custom name takes priority over the Disqus display name.")]
        IReadOnlyList<VotedAuthor> Authors,
        [property: Description("Votes per forum, most votes first.")]
        IReadOnlyList<VotedForum> Forums,
        [property: Description("The threads the user voted in most, at most 10.")]
        IReadOnlyList<VotedThread> Threads,
        [property: Description("Hours per timeline bucket: 1 for windows up to 48 hours, otherwise 24.")]
        int BucketHours,
        [property: Description("Votes per bucket of comment post time, oldest first, without gaps.")]
        IReadOnlyList<VoteBucket> Timeline,
        [property: Description("The voted comments, newest first, at most the requested limit (only IDs and metadata, no text).")]
        IReadOnlyList<VotedComment> Comments,
        [property: Description("True when there were more voted comments than the limit; the statistics still count all of them.")]
        bool CommentsTruncated);

    [Description("An author the user voted on.")]
    public sealed record VotedAuthor(
        [property: Description("Disqus user ID of the author.")] string AuthorUserId,
        [property: Description("Disqus display name the author had on the newest voted comment. A custom name (get_user_details) takes priority over it.")] string AuthorDisplayName,
        [property: Description("Comments of this author the user upvoted.")] int Upvotes,
        [property: Description("Comments of this author the user downvoted.")] int Downvotes);

    [Description("Votes of the user in one forum.")]
    public sealed record VotedForum(
        [property: Description("Disqus forum ID.")] string ForumId,
        [property: Description("Upvotes in the forum.")] int Upvotes,
        [property: Description("Downvotes in the forum.")] int Downvotes);

    [Description("Votes of the user in one thread.")]
    public sealed record VotedThread(
        [property: Description("Disqus thread ID.")] string ThreadId,
        [property: Description("Title of the thread.")] string ThreadName,
        [property: Description("URL of the thread.")] string ThreadLink,
        [property: Description("Disqus forum ID of the thread.")] string ForumId,
        [property: Description("Upvotes in the thread.")] int Upvotes,
        [property: Description("Downvotes in the thread.")] int Downvotes);

    [Description("Votes on the comments posted in one time bucket.")]
    public sealed record VoteBucket(
        [property: Description("Bucket start, ISO 8601 (UTC).")] DateTimeOffset Start,
        [property: Description("Upvotes in the bucket.")] int Upvotes,
        [property: Description("Downvotes in the bucket.")] int Downvotes);

    [Description("A comment the user voted on.")]
    public sealed record VotedComment(
        [property: Description("Disqus comment ID.")] string CommentId,
        [property: Description("up or down.")] string Vote,
        [property: Description("When the comment was posted, ISO 8601.")] DateTime Time,
        [property: Description("Disqus forum ID.")] string ForumId,
        [property: Description("Disqus thread ID.")] string ThreadId,
        [property: Description("Disqus user ID of the comment's author.")] string AuthorUserId);
}
