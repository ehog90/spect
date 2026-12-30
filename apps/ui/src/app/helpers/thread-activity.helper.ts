import { CommentShare, TimelineAxis, TimelineBar, TimelineSpan } from '@app/types/chart.type';
import { StreamingTimeWindow, ThreadUser } from '@app/types/thread.type';
import { EngagementBucket, InteractionData, RelationMaps } from '@app/types/vote.type';

/** The users' partners as the relation maps of the interaction charts. */
export function toThreadRelations(users: ThreadUser[]): RelationMaps {
   const maps: RelationMaps = { upvotesByVoter: {}, downvotesByVoter: {}, repliesByReplier: {} };
   for (const { userId, partners } of users) {
      for (const partner of partners) {
         const add = (map: Record<string, Record<string, number>>, count: number) => {
            if (count > 0) {
               (map[userId] ??= {})[partner.userId] = count;
            }
         };
         add(maps.upvotesByVoter, partner.upvotes);
         add(maps.downvotesByVoter, partner.downvotes);
         add(maps.repliesByReplier, partner.replies);
      }
   }
   return maps;
}

/** What the analyses of the interaction charts need of a thread's participants. */
export function toThreadAnalysis(users: ThreadUser[]): InteractionData {
   const activity = new Map<string, EngagementBucket>();
   const commentsByUser: Record<string, number> = {};
   const firstSeen: Record<string, string> = {};
   for (const { userId, buckets } of users) {
      if (buckets.length) {
         firstSeen[userId] = buckets[0].bucket;
      }
      for (const { bucket, comments, upvotes, downvotes } of buckets) {
         const total = activity.get(bucket) ?? { bucket, comments: 0, upvotes: 0, downvotes: 0 };
         total.comments += comments;
         total.upvotes += upvotes;
         total.downvotes += downvotes;
         activity.set(bucket, total);
         if (comments) {
            commentsByUser[userId] = (commentsByUser[userId] ?? 0) + comments;
         }
      }
   }
   return { ...toThreadRelations(users), activity: [...activity.values()], commentsByUser, firstSeen };
}

const floorTo = (time: number, size: number) => Math.floor(time / size) * size;

/**
 * The axis covering every user's activity, the thread's creation and its streaming intervals, merging buckets of
 * `bucketMinutes` until at most `maxBars` bars are left. `null` when nobody did anything.
 */
export function buildTimelineAxis(
   users: ThreadUser[],
   created: Date | string | undefined,
   windows: StreamingTimeWindow[],
   maxBars: number,
   bucketMinutes: number,
): TimelineAxis | null {
   const bucketMs = bucketMinutes * 60_000;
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
   const start = floorTo(
      times.reduce((a, b) => Math.min(a, b)),
      bucketMs,
   );
   const end =
      floorTo(
         times.reduce((a, b) => Math.max(a, b)),
         bucketMs,
      ) + bucketMs;
   const buckets = Math.round((end - start) / bucketMs);
   const merge = Math.max(1, Math.ceil(buckets / Math.max(1, maxBars)));
   return { start, step: merge * bucketMs, count: Math.ceil(buckets / merge) };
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
   const position = (time: string) =>
      Math.min(axis.count, Math.max(0, (Date.parse(time) - axis.start) / axis.step));
   return windows.map((w) => ({ from: position(w.from), to: position(w.to) })).filter((s) => s.to > s.from);
}

/** The commenters by their share of the thread's comments, the largest first. */
export function toCommentShares(users: ThreadUser[]): CommentShare[] {
   const commenters = users
      .map((user) => ({ user, comments: sumUser(user).comments }))
      .filter((entry) => entry.comments > 0);
   const total = commenters.reduce((sum, entry) => sum + entry.comments, 0);
   return commenters
      .sort((a, b) => b.comments - a.comments)
      .map(({ user, comments }) => ({
         userId: user.userId,
         displayName: user.displayName,
         userName: user.userName,
         comments,
         replies: user.replies,
         receivedUpvotes: user.receivedUpvotes,
         receivedDownvotes: user.receivedDownvotes,
         share: comments / total,
      }));
}

export function formatShare(share: number): string {
   return share < 0.001 ? '<0,1%' : `${(share * 100).toLocaleString('hu-HU', { maximumFractionDigits: 1 })}%`;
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
