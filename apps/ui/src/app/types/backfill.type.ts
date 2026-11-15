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

/**
 * Payload of the `outdated_users_backfill_progress` Socket.IO event: progress of the cron-triggered
 * refresh of outdated user data (not started by a user). See docs/outdated-users-backfill-progress.md.
 */
export type OutdatedUsersBackfillProgressMessage = {
   /** ISO 8601 timestamp of when the check started inside the worker. */
   startedAt: string;
   /** `total` is null while `counting` and set from `started` onwards. */
   status: 'counting' | 'started' | 'in_progress' | 'completed';
   /** Number of outdated users found at the start of the run. Null until the count finishes. */
   total: number | null;
   /** Users processed so far (updated + failed). */
   processed: number;
   updated: number;
   /** Users whose refresh failed (skipped, retried on the next run). */
   failed: number;
   /** ISO 8601 timestamp of when this message was published. */
   updatedAt: string;
};

export type BackfillResult = {
   backfilled: ForumAndCount[];
   startTime: string | Date;
   endTime: string | Date;
};

export type OutdatedUsersSnapshotStatus =
   | 'pending'
   | 'counting'
   | 'in_progress'
   | 'completed'
   | 'failed'
   | 'cancelled';

/** Key of a series in the Highcharts response. `name` is only for display. */
export type UserBackfillSeries = 'TotalUsers' | 'ProcessedUsers' | 'ProgressPercent' | 'RunTimeSec';

/**
 * Point of a snapshot series. `x` is the snapshot's `createdAt` in epoch milliseconds.
 * `y` is null when the value is not known yet (e.g. total users while the run is counting).
 */
export type OutdatedUsersSnapshotPoint = {
   x: number;
   y: number | null;
   snapshotId: string;
   status: OutdatedUsersSnapshotStatus;
};

export type OutdatedUsersSnapshotSeries = {
   series: UserBackfillSeries;
   name: string;
   data: OutdatedUsersSnapshotPoint[];
};

/** Response of `GET /api/outdated-users-snapshots/highcharts`. */
export type OutdatedUsersSnapshotHighcharts = {
   series: OutdatedUsersSnapshotSeries[];
};
