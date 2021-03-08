import { LivePostBody } from './live-post';
import { LiveTypingBody } from './live-typing';
import { LiveVoteBody } from './live-vote';

export interface LiveRoot {
  version: number;
  message_type: 'typing' | 'Vote' | 'Post';
  firehose_id: string;
  message_body: LivePostBody | LiveTypingBody | LiveVoteBody;
}
