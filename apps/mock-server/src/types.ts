// The contract is the UI's own types, so `tsc` fails here when the UI changes what it expects.
export type { ChronologyView, Comment, CommentChronology, CommentGeo } from '../../ui/src/app/types/comment.type.ts';
export type { WatchedForum } from '../../ui/src/app/types/forum.type.ts';
export type { LiveThreadsMessage, TickEvent } from '../../ui/src/app/types/live.type.ts';
export type { EssentialData } from '../../ui/src/app/types/search.type.ts';
export type {
  StreamingTimeWindow,
  Thread,
  ThreadStatPoint,
  ThreadUser,
  ThreadUserActivity,
  ThreadUserBucket,
  ThreadUserPartner,
} from '../../ui/src/app/types/thread.type.ts';
export type { User } from '../../ui/src/app/types/user.type.ts';
export type { Vote } from '../../ui/src/app/types/vote.type.ts';
