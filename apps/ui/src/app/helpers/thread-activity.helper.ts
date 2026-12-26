import { TimelineAxis, TimelineBar, TimelineSpan } from '@app/types/chart.type';
import { StreamingTimeWindow, ThreadUser } from '@app/types/thread.type';

/** Resolution of the backend's activity buckets. */
const BUCKET_MS = 10 * 60 * 1000;

const floorBucket = (time: number) => Math.floor(time / BUCKET_MS) * BUCKET_MS;

/**
 * The axis covering every user's activity, the thread's creation and its streaming intervals, merging buckets
 * until at most `maxBars` bars are left. `null` when nobody did anything.
 */
export function buildTimelineAxis(
   users: ThreadUser[],
   created: Date | string | undefined,
   windows: StreamingTimeWindow[],
   maxBars: number,
): TimelineAxis | null {
   const times = users.flatMap((user) => user.buckets.map((b) => Date.parse(b.bucket)));
   if (times.length === 0) {
      return null;
   }
   const createdTime = created ? new Date(created).getTime() : NaN;
   if (!Number.isNaN(createdTime)) {
      times.push(createdTime);
   }
   for (const window of windows) {
      times.push(Date.parse(window.from), Date.parse(window.to));
   }
   const start = floorBucket(times.reduce((a, b) => Math.min(a, b)));
   const end = floorBucket(times.reduce((a, b) => Math.max(a, b))) + BUCKET_MS;
   const buckets = Math.round((end - start) / BUCKET_MS);
   const merge = Math.max(1, Math.ceil(buckets / Math.max(1, maxBars)));
   return { start, step: merge * BUCKET_MS, count: Math.ceil(buckets / merge) };
}

/** The user's buckets summed into the bars of the axis, empty bars omitted. */
export function toTimelineBars(user: ThreadUser, axis: TimelineAxis): TimelineBar[] {
   const bars = new Map<number, TimelineBar>();
   for (const bucket of user.buckets) {
      const index = Math.floor((Date.parse(bucket.bucket) - axis.start) / axis.step);
      const bar = bars.get(index) ?? { index, comments: 0, upvotes: 0, downvotes: 0 };
      bar.comments += bucket.comments;
      bar.upvotes += bucket.upvotes;
      bar.downvotes += bucket.downvotes;
      bars.set(index, bar);
   }
   return [...bars.values()];
}

export function toTimelineSpans(windows: StreamingTimeWindow[], axis: TimelineAxis): TimelineSpan[] {
   const position = (time: string) => Math.min(axis.count, Math.max(0, (Date.parse(time) - axis.start) / axis.step));
   return windows.map((w) => ({ from: position(w.from), to: position(w.to) })).filter((s) => s.to > s.from);
}

export function sumUser(user: ThreadUser) {
   return user.buckets.reduce(
      (sum, b) => ({
         comments: sum.comments + b.comments,
         upvotes: sum.upvotes + b.upvotes,
         downvotes: sum.downvotes + b.downvotes,
      }),
      { comments: 0, upvotes: 0, downvotes: 0 },
   );
}
