import { DisqusVote } from '@ehog90/spect-entities';

export class VoteEvent {
  constructor(public readonly vote: DisqusVote) {}
}
