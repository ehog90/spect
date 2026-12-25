import type { UserVoteBalance, VoteBalanceSideView } from '@app/types/vote.type';

/** The two columns of totals of a vote balance. */
export function voteBalanceSides(data: UserVoteBalance): VoteBalanceSideView[] {
   return [
      { key: 'given', label: 'Adott', icon: 'paper-plane', data: data.given, people: 'szerzőre' },
      { key: 'received', label: 'Kapott', icon: 'inbox', data: data.received, people: 'szavazótól' },
   ];
}

export function isVoteBalanceEmpty(data: UserVoteBalance): boolean {
   const { given, received } = data;
   return given.upvotes + given.downvotes + received.upvotes + received.downvotes === 0;
}
