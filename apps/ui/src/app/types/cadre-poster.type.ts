import { WordCloudLayout } from '@app/types/word-cloud.type';
import { UserActivity, UserBenchmark } from '@app/types/user.type';

export type PosterStepId = 'activity' | 'benchmark' | 'avatar' | 'images' | 'wordCloud' | 'render';

export type PosterStepStatus = 'pending' | 'active' | 'done' | 'error';

export type PosterStep = {
   id: PosterStepId;
   label: string;
   status: PosterStepStatus;
   /** 0 to 1. */
   progress: number;
   /** Short human readable note, such as the number of loaded items. */
   detail: string | null;
};

export type PosterStepUpdate = Partial<Pick<PosterStep, 'status' | 'progress' | 'detail'>>;

export type PosterProgressReporter = (id: PosterStepId, update: PosterStepUpdate) => void;

/** Everything the cadre sheet image needs, fetched for one profile and one time window. */
export type CadrePosterData = {
   activity: UserActivity;
   benchmarkHistory: UserBenchmark[];
   avatar: HTMLImageElement | null;
   images: HTMLImageElement[];
   wordCloud: WordCloudLayout | null;
};
