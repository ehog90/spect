import type { MockThread } from './data.ts';
import type {
  ChronologyView,
  Comment,
  CommentChronology,
  ThreadStatPoint,
  ThreadUser,
  ThreadUserActivity,
  ThreadUserBucket,
  ThreadUserPartner,
} from './types.ts';

const BUCKET_MS = 10 * 60_000;
const bucketOf = (time: Date, size = BUCKET_MS) => new Date(Math.floor(time.getTime() / size) * size).toISOString();

export function threadStats(thread: MockThread, hours: number, bucketMinutes: number): ThreadStatPoint[] {
  const from = hours > 0 ? Date.now() - hours * 3_600_000 : 0;
  const points = new Map<string, Required<ThreadStatPoint>>();
  const at = (time: Date) => {
    const bucket = bucketOf(time, bucketMinutes * 60_000);
    const point = points.get(bucket) ?? { bucket, comments: 0, votes: 0, downvotes: 0 };
    points.set(bucket, point);
    return point;
  };
  for (const comment of thread.comments) {
    at(comment.commentBody.time).comments++;
  }
  for (const vote of thread.votes) {
    const point = at(vote.time);
    point.votes++;
    if (vote.vote === -1) point.downvotes++;
  }
  return [...points.values()]
    .filter((p) => Date.parse(p.bucket) >= from)
    .sort((a, b) => a.bucket.localeCompare(b.bucket));
}

/** The same aggregation as `ThreadUserActivityBuilder` of the .NET API. */
export function userActivity(thread: MockThread, bucketMinutes: number): ThreadUserActivity {
  type Tally = Omit<ThreadUser, 'buckets' | 'partners'> & {
    buckets: Map<string, ThreadUserBucket>;
    partners: Map<string, ThreadUserPartner>;
  };
  const tallies = new Map<string, Tally>();
  const of = (userId: string) => {
    let tally = tallies.get(userId);
    if (!tally) {
      tally = {
        userId,
        displayName: null,
        userName: null,
        replies: 0,
        receivedReplies: 0,
        receivedUpvotes: 0,
        receivedDownvotes: 0,
        buckets: new Map(),
        partners: new Map(),
      };
      tallies.set(userId, tally);
    }
    return tally;
  };
  const bucket = (tally: Tally, time: Date) => {
    const key = bucketOf(time, bucketMinutes * 60_000);
    const value = tally.buckets.get(key) ?? { bucket: key, comments: 0, upvotes: 0, downvotes: 0 };
    tally.buckets.set(key, value);
    return value;
  };
  const partner = (tally: Tally, userId: string) => {
    const value = tally.partners.get(userId) ?? { userId, replies: 0, upvotes: 0, downvotes: 0 };
    tally.partners.set(userId, value);
    return value;
  };
  const authors = new Map(thread.comments.map((c) => [c.commentBody.disqusId, c.commentBody.author.userId]));

  for (const comment of thread.comments) {
    const { author, time } = comment.commentBody;
    const user = of(author.userId);
    user.displayName ??= author.displayName;
    user.userName ??= author.userName;
    bucket(user, time).comments++;
    if (!comment.parentCommentId) continue;
    user.replies++;
    const parentAuthor = authors.get(comment.parentCommentId);
    if (!parentAuthor || parentAuthor === author.userId) continue;
    partner(user, parentAuthor).replies++;
    of(parentAuthor).receivedReplies++;
  }
  for (const vote of thread.votes) {
    const up = vote.vote === 1;
    const voter = of(vote.voterUserId);
    bucket(voter, vote.time)[up ? 'upvotes' : 'downvotes']++;
    of(vote.recipientUserId)[up ? 'receivedUpvotes' : 'receivedDownvotes']++;
    if (vote.recipientUserId !== vote.voterUserId) {
      partner(voter, vote.recipientUserId)[up ? 'upvotes' : 'downvotes']++;
    }
  }

  const total = (items: { upvotes: number; downvotes: number }[]) =>
    items.reduce((sum, i) => sum + i.upvotes + i.downvotes, 0);
  const activity = (user: ThreadUser) => total(user.buckets) + user.buckets.reduce((sum, b) => sum + b.comments, 0);
  return {
    users: [...tallies.values()]
      .filter((t) => t.buckets.size > 0)
      .map((t) => ({
        ...t,
        buckets: [...t.buckets.values()].sort((a, b) => a.bucket.localeCompare(b.bucket)),
        partners: [...t.partners.values()]
          .sort((a, b) => b.replies + b.upvotes + b.downvotes - (a.replies + a.upvotes + a.downvotes))
          .filter((p, rank) => rank < 50 || p.replies > 0),
      }))
      .sort((a, b) => activity(b) - activity(a) || a.userId.localeCompare(b.userId)),
  };
}

const newestFirst = (a: Comment, b: Comment) => b.commentBody.time.getTime() - a.commentBody.time.getTime();

/** Root comments newest first, a page at a time, each with its whole reply tree; the cursor is the offset. */
export function chronology(thread: MockThread, limit: number, cursor: number): ChronologyView {
  const replies = new Map<string, Comment[]>();
  for (const comment of thread.comments) {
    if (comment.parentCommentId) {
      replies.set(comment.parentCommentId, [...(replies.get(comment.parentCommentId) ?? []), comment]);
    }
  }
  const tree = (comment: Comment, level: number): CommentChronology => ({
    comment,
    level,
    children: (replies.get(comment.commentBody.disqusId) ?? []).map((reply) => tree(reply, level + 1)),
  });
  const roots = thread.comments.filter((c) => !c.parentCommentId).sort(newestFirst);
  return {
    thread: thread.info,
    chronology: roots.slice(cursor, cursor + limit).map((c) => tree(c, 0)),
    nextCursor: cursor + limit < roots.length ? String(cursor + limit) : null,
  };
}

export function chronologyText(thread: MockThread): string {
  return [...thread.comments]
    .sort(newestFirst)
    .map((c) => `${c.commentBody.time.toISOString()} ${c.commentBody.author.displayName}: ${c.commentBody.message.raw}`)
    .join('\n');
}
