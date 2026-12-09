import { LiveVoteBody } from './vote.live.js';

type VoteType = 'UPVOTE' | 'DOWNVOTE' | 'VOTE_REMOVAL';
type VoteTypeEmoji = '👍' | '👎' | '🖐️';

export class DisqusVote {
  public commentId?: string;
  public threadId?: string;
  public voteId?: string;
  public vote?: number;
  public votePrev?: number;
  public recipientUserId?: string;
  public voterUserId?: string;
  public forumId?: string;

  public static fromLivePost(lv: LiveVoteBody, forumId: string): DisqusVote {
    const vote = new DisqusVote();
    vote.commentId = lv.vote.recipient_post_id;
    vote.threadId = lv.thread_id;
    vote.voteId = lv.id;
    vote.vote = lv.vote.vote;
    vote.votePrev = lv.vote.vote_prev;
    vote.voterUserId = lv.vote.voter_id;
    vote.recipientUserId = lv.vote.recipient_user_id;
    vote.forumId = forumId;
    return vote
  }

  public voteType(): VoteType {
    if (this.vote === 1) {
      return 'UPVOTE';
    }
    if (this.vote === -1) {
      return 'DOWNVOTE';
    }
    if (this.vote === 0) {
      return 'VOTE_REMOVAL';
    }
    return 'VOTE_REMOVAL';
  }

  public voteTypeEmoji(): VoteTypeEmoji {
    if (this.vote === 1) {
      return '👍';
    }
    if (this.vote === -1) {
      return '👎';
    }
    if (this.vote === 0) {
      return '🖐️';
    }
    return '🖐️';
  }
}
