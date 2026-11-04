import { ChartType } from '@app/types/chart.type';

export class SetChartHours {
   static readonly type = '[Chart] Set Chart Hours';

   constructor(public readonly hours: number) {}
}

export class SetChartResolution {
   static readonly type = '[Chart] Set Chart Resolution';

   constructor(public readonly resolution: number) {}
}

export class ToggleForumDisabled {
   static readonly type = '[Chart] Toggle Forum Disabled';

   constructor(public readonly forumId: string) {}
}

export class SetForumsVisibility {
   static readonly type = '[Chart] Set Forums Visibility';

   constructor(
      public readonly forumIds: string[],
      public readonly visible: boolean,
   ) {}
}

export class InvertForumsVisibility {
   static readonly type = '[Chart] Invert Forums Visibility';

   constructor(public readonly forumIds: string[]) {}
}

export class SetChartType {
   static readonly type = '[Chart] Set Chart Type';

   constructor(public readonly type: ChartType) {}
}
