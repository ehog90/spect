import type { Chart } from 'angular-highcharts';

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

/** Options accepted by `angular-highcharts`' `Chart`, whose bundled Highcharts typings differ slightly from `highcharts`. */
export type AngularChartOptions = ConstructorParameters<typeof Chart>[0];

/** One value line of a chart tooltip card. */
export type ChartTooltipRow = {
   color: string;
   label: string;
   value: string;
};

export type HighchartsForumData = {
   key: string;
   color: string;
   data: [number, number][];
   name: string;
   visible?: boolean;
};
