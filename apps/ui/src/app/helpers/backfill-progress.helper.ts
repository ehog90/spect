import { BackfillProgressMessage, OutdatedUsersBackfillProgressMessage } from '@app/types/backfill.type';

export const isBackfillRunning = (progress: BackfillProgressMessage | null | undefined): boolean =>
   progress?.status === 'started' || progress?.status === 'in_progress';

export const backfillPercent = (progress: BackfillProgressMessage | null | undefined): number =>
   progress && progress.forumsTotal > 0
      ? Math.round((progress.forumsCompleted / progress.forumsTotal) * 100)
      : 0;

export const isOutdatedUsersBackfillRunning = (
   progress: OutdatedUsersBackfillProgressMessage | null | undefined,
): boolean =>
   progress?.status === 'counting' || progress?.status === 'started' || progress?.status === 'in_progress';

export const outdatedUsersBackfillPercent = (
   progress: OutdatedUsersBackfillProgressMessage | null | undefined,
): number => {
   if (!progress) {
      return 0;
   }
   if (progress.status === 'completed') {
      return 100;
   }
   return progress.total ? Math.min(100, Math.round((progress.processed / progress.total) * 100)) : 0;
};
