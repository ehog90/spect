import { DisqusComment } from '@ehog90/spect-entities';

export class BulkNewCommentsEvent {
  constructor(public readonly comments: DisqusComment[]) {}
}
