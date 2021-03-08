import { LiveVoteBody } from '../live/live-vote';

export class DisqusVote {
  public commentId: string;
  public threadId: string;
  public voteId: string;
  public vote: number;
  public votePrev: number;
  public recipientUserId: string;
  public voterUserId: string;
  public forumId: string;

  public static fromLivePost(post: LiveVoteBody): DisqusVote {
    const vote = new DisqusVote();
    vote.commentId = post.vote.recipient_post_id;
    vote.threadId = post.thread_id;
    vote.voteId = post.id;
    vote.votePrev = post.vote.vote;
    vote.votePrev = post.vote.vote_prev;
    vote.voterUserId = post.vote.voter_id;
    vote.recipientUserId = post.vote.recipient_post_id;
    vote.forumId = null;
    return vote;
  }
}
