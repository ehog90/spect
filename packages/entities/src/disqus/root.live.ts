import { LivePostBody } from './post.live.js';
import { LiveTypingBody } from './typing.live.js';
import { LiveVoteBody } from './vote.live.js';

export interface LiveRoot {
  version: number;
  message_type: 'typing' | 'Vote' | 'Post';
  firehose_id: string;
  message_body: LivePostBody | LiveTypingBody | LiveVoteBody;
}
