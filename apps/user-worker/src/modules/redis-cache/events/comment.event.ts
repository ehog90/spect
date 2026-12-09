import { DisqusComment } from '@ehog90/spect-entities';

export class CommentEvent {
  constructor(public readonly comment: DisqusComment) {}
}
