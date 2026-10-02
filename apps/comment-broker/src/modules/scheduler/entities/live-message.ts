import { LiveRoot } from '@ehog90/spect-entities';

export interface LiveMessage {
  forumId: string;
  threadId: string;
  slug?: string;
  message: LiveRoot;
}
