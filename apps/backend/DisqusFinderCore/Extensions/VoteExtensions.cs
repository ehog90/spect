using DisqusFinderCore.Entities;

namespace DisqusFinderCore.Extensions
{
    public static class VoteExtensions
    {
        public static DisqusVote ToVote(dynamic messageBodyOriginal, string forumId)
        {
            return new DisqusVote
            {
                CommentId = messageBodyOriginal.vote.recipient_post_id,
                ThreadId = messageBodyOriginal.thread_id,
                Vote = messageBodyOriginal.vote.vote,
                VoteId = messageBodyOriginal.vote.id,
                VotePrev = messageBodyOriginal.vote.vote_prev,
                VoterUserId = messageBodyOriginal.vote.voter_id,
                RecipientUserId = messageBodyOriginal.vote.recipient_user_id,
                ForumId = forumId
            };
        }
    }
}