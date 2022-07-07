import { DisqusComment } from '@ehog90/spect-entities';

export class NewCommentEvent {
  constructor(public readonly comment: DisqusComment) {}
}
