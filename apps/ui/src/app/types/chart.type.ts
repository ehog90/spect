export enum ChartType {
   Line = 'line',
   Spline = 'spline',
   Area = 'area',
   Areaspline = 'areaspline',
   Column = 'column',
}

export type ForumStat = {
   time: string;
   entries: { [key: string]: number };
};

/** Absolute time window a histogram should cover (inclusive start, exclusive end). */
export type ActivityRange = {
   start: Date;
   end: Date;
};

export type HighchartsForumData = {
   key: string;
   color: string;
   data: [number, number][];
   name: string;
   visible?: boolean;
};
