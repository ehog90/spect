import { ForumAndCount } from '@app/types/forum.type';

/** Payload of the `backfill_progress` Socket.IO event: a full snapshot of a comment backfill run. */
export type BackfillProgressMessage = {
   backfillId: string;
   status: 'started' | 'in_progress' | 'completed' | 'failed';
   /** Effective lookback in hours, after clamping to the comment cache window. */
   hours: number;
   startedAt: string;
   /** Comments older than this are not backfilled. */
   earliestTime: string;
   updatedAt: string;
   /** Set in the terminal states (completed / failed), otherwise null. */
   finishedAt: string | null;
   forumsTotal: number;
   forumsCompleted: number;
   /** Sum of the comment counts of the completed forums. */
   totalComments: number;
   forums: { forumId: string; count: number; completed: boolean }[];
   /** Set when status is failed, otherwise null. */
   error: string | null;
};

export type BackfillResult = {
   backfilled: ForumAndCount[];
   startTime: string | Date;
   endTime: string | Date;
};
