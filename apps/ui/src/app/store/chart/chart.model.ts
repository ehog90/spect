import { ChartType } from '@app/types/chart.type';

export type ChartStateModel = {
   resolution: number;
   hours: number;
   type: ChartType;
   hiddenForumIds: string[];
};
