import { LivePostBody } from './post.live';
import { LiveTypingBody } from './typing.live';
import { LiveVoteBody } from './vote.live';

export interface LiveRoot {
  version: number;
  message_type: 'typing' | 'Vote' | 'Post';
  firehose_id: string;
  message_body: LivePostBody | LiveTypingBody | LiveVoteBody;
}
