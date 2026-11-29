import type { UserBlockType } from '@ehog90/spect-entities';

// The Disqus block stored on a user. `until` is null for MEGA (indefinite) blocks.
export type DisqusBlock = {
  type: UserBlockType;
  since: Date;
  until: Date | null;
};

export type UserDisqusBlock = {
  userId: string;
  disqusBlocked: DisqusBlock;
};

// Messages published on the `spect:disqus-block-changed` Redis channel.
export type DisqusBlockChangeMessage =
  `disqus-block:${string}:${UserBlockType}` | `disqus-unblock:${string}`;
