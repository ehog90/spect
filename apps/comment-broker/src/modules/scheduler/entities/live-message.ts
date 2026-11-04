import { LiveRoot } from '@ehog90/spect-entities';

export type LiveMessage = {
  forumId: string;
  threadId: string;
  slug?: string;
  message: LiveRoot;
};
