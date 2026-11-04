import { BackfillProgressMessage } from '@app/types/backfill.type';

export const isBackfillRunning = (progress: BackfillProgressMessage | null | undefined): boolean =>
   progress?.status === 'started' || progress?.status === 'in_progress';

export const backfillPercent = (progress: BackfillProgressMessage | null | undefined): number =>
   progress && progress.forumsTotal > 0
      ? Math.round((progress.forumsCompleted / progress.forumsTotal) * 100)
      : 0;
