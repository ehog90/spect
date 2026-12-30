import type { Chart } from 'angular-highcharts';
import type { CampAnalysis, RelationMaps } from '@app/types/vote.type';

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

/** Time axis shared by the per-user timelines: `count` bars of `step` ms from `start`, drawn newest first. */
export type TimelineAxis = {
   start: number;
   step: number;
   count: number;
};

/** A user's activity in one bar of a `TimelineAxis`; `index` 0 is the oldest bar. */
export type TimelineBar = {
   index: number;
   comments: number;
   upvotes: number;
   downvotes: number;
};

/** One commenter's part of a thread's comments. */
export type CommentShare = {
   userId: string;
   displayName: string | null;
   userName: string | null;
   comments: number;
   replies: number;
   receivedUpvotes: number;
   receivedDownvotes: number;
   /** Fraction of all comments of the thread, 0–1. */
   share: number;
};

/** A live streaming interval as a fractional bar range of a `TimelineAxis`. */
export type TimelineSpan = {
   from: number;
   to: number;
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

/** One Leiden community-detection job for the clustering worker. */
export type LeidenRequest = {
   kind: 'leiden';
   reqId: number;
   /** Node count; nodes are the indices 0..n-1. */
   n: number;
   /** Flattened edge endpoint index pairs: [from0,to0, from1,to1, ...]. Direction is ignored. */
   edges: Int32Array;
   /** One positive weight per edge. */
   weights: Float32Array;
   /** Modularity resolution: higher values give more, smaller communities. */
   resolution: number;
};

/** Rearranges a settled layout into one island per community, in the clustering worker. */
export type ClusterSeparationRequest = {
   kind: 'separate';
   reqId: number;
   /** Interleaved node positions [x0,y0,z0, x1,...]. */
   positions: Float32Array;
   /** Community index per node. */
   membership: Int32Array;
   /** Number of communities. */
   count: number;
};

/** One camp-finding job for the clustering worker. */
export type CampsRequest = {
   kind: 'camps';
   reqId: number;
   relations: RelationMaps;
};

export type ClusterWorkerRequest = LeidenRequest | ClusterSeparationRequest | CampsRequest;

export type LeidenResult = {
   /** Community index per node, numbered by size: 0 is the largest community. */
   membership: Int32Array;
   /** Member count per community, largest first. */
   sizes: number[];
   /** Modularity of the partition on the input graph. */
   modularity: number;
};

export type ClusterWorkerResponse =
   | ({ kind: 'leiden'; reqId: number } & LeidenResult)
   | { kind: 'separate'; reqId: number; positions: Float32Array }
   | { kind: 'camps'; reqId: number; camps: CampAnalysis };
