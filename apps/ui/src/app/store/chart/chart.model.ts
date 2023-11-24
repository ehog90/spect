import { ChartType } from '@app/types';

export type ChartStateModel = {
   resolution: number;
   hours: number;
   type: ChartType;
   hiddenForumIds: string[];
};
